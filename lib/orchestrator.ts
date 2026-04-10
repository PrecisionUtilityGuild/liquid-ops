import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import { EventEmitter } from "events";
import path from "path";
import {
  saveSessionId,
  getSession,
  markSessionDone,
  updateSessionTokens,
  trackJob,
  getActiveJobsSnapshot,
  markRunningJobsAsOrphaned,
  pruneStaleJobs,
} from "./session-registry";

export interface AgentConfig {
  unit: string;
  runtime: "claude" | "codex" | "gemini";
  /** Optional model override (primarily for codex runtime). */
  model?: string;
  binaryPath?: string;
  args?: string[];
  permissionMode?: "default" | "bypassPermissions" | "plan" | "dontAsk";
  /** When false, OVERSEER is instructed not to invoke this unit. Defaults to true. */
  enabled?: boolean;
}

export interface AgentOptions {
  config: AgentConfig;
  prompt: string;
  repoPath: string;
  systemPrompt?: string;
  sessionId?: string;
  agentConfigs?: AgentConfig[];
}

export interface ActiveJobInfo {
  jobId: string;
  unit: string;
  repoPath: string;
  missionId?: number;
  startedAt: number;
  status?: string;
  output?: string;
  completedAt?: number;
  sessionId?: string;
}

export class AgentProcess extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  public id: string;
  public startedAt: number = Date.now();
  public meta: {
    unit: string;
    repoPath: string;
    runtime?: AgentConfig["runtime"];
  } = {
    unit: "",
    repoPath: "",
    runtime: undefined,
  };

  constructor(id: string) {
    super();
    this.id = id;
  }

  public async start(options: AgentOptions) {
    const {
      config,
      prompt,
      repoPath,
      systemPrompt,
      agentConfigs = [],
    } = options;

    const restEnv = { ...process.env };
    delete restEnv.CLAUDECODE;
    const spawnEnv = { ...restEnv, CLAUDECODE: "" };

    if (config.runtime === "codex") {
      // Codex: system prompt prepended to the full prompt (no dedicated --system-prompt flag).
      // Use --dangerously-bypass-approvals-and-sandbox so RECON/ENGINEER have full file access
      // without interactive approval prompts. They run in a controlled server context.
      const fullPrompt = systemPrompt
        ? `${systemPrompt}\n\n---\n\nDIRECTIVE:\n${prompt}`
        : prompt;
      const isOverseer = config.unit.toUpperCase() === "OVERSEER";
      const resumed = isOverseer ? getSession(repoPath, config.unit) : null;
      const model = config.model ?? (isOverseer ? "gpt-5.4" : undefined);
      const mcpServerPath = path.resolve(process.cwd(), "mcp-server/index.mjs");

      // Read RECON/ENGINEER runtimes from agentConfigs so the liquid-ops MCP
      // can dispatch child units with the matching runtime.
      const reconRuntime =
        agentConfigs.find((c) => c.unit.toUpperCase() === "RECON")?.runtime ??
        "codex";
      const engineerRuntime =
        agentConfigs.find((c) => c.unit.toUpperCase() === "ENGINEER")
          ?.runtime ?? "codex";

      const codexMcpArgs = [
        "-c",
        'mcp_servers.liquid-shadow.command="liquid-shadow-mcp"',
        "-c",
        "mcp_servers.liquid-shadow.args=[]",
        "-c",
        'mcp_servers.liquid-ops.command="node"',
        "-c",
        `mcp_servers.liquid-ops.args=[${JSON.stringify(mcpServerPath)}]`,
      ];

      const args = resumed?.sessionId
        ? [
            "exec",
            "resume",
            ...(config.args ?? []),
            ...codexMcpArgs,
            "--json",
            "--dangerously-bypass-approvals-and-sandbox",
            ...(model ? ["-m", model] : []),
            resumed.sessionId,
            fullPrompt,
          ]
        : [
            "exec",
            ...(config.args ?? []),
            ...codexMcpArgs,
            "--json",
            "--dangerously-bypass-approvals-and-sandbox",
            ...(model ? ["-m", model] : []),
            fullPrompt,
          ];

      console.log(
        `[Orchestrator] Spawning codex [${config.unit}] in ${repoPath}${resumed?.sessionId ? " (resume)" : ""}${model ? ` [model=${model}]` : ""}`,
      );
      this.process = spawn("codex", args, {
        cwd: repoPath,
        env: {
          ...spawnEnv,
          OVERSEER_RUNTIME: config.runtime,
          OVERSEER_MODEL: model ?? "",
          RECON_RUNTIME: reconRuntime,
          ENGINEER_RUNTIME: engineerRuntime,
        },
      });
    } else if (config.runtime === "gemini") {
      // Gemini CLI: fire-and-forget, one-shot. Prompt via -p flag, stream-json output.
      // --approval-mode yolo auto-approves all tool calls (equivalent of codex bypass).
      // MCP servers must be pre-configured via `gemini mcp add` — pass names via
      // --allowed-mcp-server-names to scope which servers this invocation can use.
      const fullPrompt = systemPrompt
        ? `${systemPrompt}\n\n---\n\nDIRECTIVE:\n${prompt}`
        : prompt;

      const args: string[] = [
        ...(config.args ?? []),
        "-p",
        fullPrompt,
        "-o",
        "stream-json",
        "--approval-mode",
        "yolo",
      ];

      const bin = config.binaryPath || "gemini";
      console.log(
        `[Orchestrator] Spawning gemini [${config.unit}] in ${repoPath}`,
      );
      this.process = spawn(bin, args, { cwd: repoPath, env: spawnEnv });
    } else {
      // Claude: prompt delivered via stdin (positional arg no longer supported)
      // Pass the liquid-shadow MCP server inline so the subprocess gets it regardless of cwd
      // Resolve the liquid-ops-mcp server path relative to this file
      const mcpServerPath = path.resolve(process.cwd(), "mcp-server/index.mjs");
      const isOverseer = config.unit.toUpperCase() === "OVERSEER";
      const resumed = isOverseer ? getSession(repoPath, config.unit) : null;

      // Read RECON/ENGINEER runtimes from agentConfigs so the mcp-server spawns the right binary
      const reconRuntime =
        agentConfigs.find((c) => c.unit.toUpperCase() === "RECON")?.runtime ??
        "codex";
      const engineerRuntime =
        agentConfigs.find((c) => c.unit.toUpperCase() === "ENGINEER")
          ?.runtime ?? "codex";

      const mcpConfig = JSON.stringify({
        mcpServers: {
          "liquid-shadow": {
            command: "liquid-shadow-mcp",
            args: [],
            env: {},
            type: "stdio",
          },
          "liquid-ops": {
            command: "node",
            args: [mcpServerPath],
            env: {
              OVERSEER_RUNTIME: config.runtime,
              OVERSEER_MODEL: config.model ?? "",
              RECON_RUNTIME: reconRuntime,
              ENGINEER_RUNTIME: engineerRuntime,
            },
            type: "stdio",
          },
        },
      });

      const args: string[] = [
        ...(config.args ?? []),
        "-p",
        "--input-format=stream-json",
        "--verbose",
        "--include-partial-messages",
        "--output-format=stream-json",
        "--mcp-config",
        mcpConfig,
        "--tools",
        '""',
        "--strict-mcp-config",
      ];

      if (config.permissionMode) {
        args.push("--permission-mode", config.permissionMode);
      }
      // Claude's -p mode can terminate between turns. Resume preserves OVERSEER
      // continuity even when a hot process is not available.
      if (resumed?.sessionId) {
        args.push("--resume", resumed.sessionId);
      }

      // OVERSEER only gets ops/planning tools + unit dispatchers.
      // Investigation tools (shadow_search_*, shadow_analyze_*, shadow_recon_*, shadow_inspect_*)
      // are intentionally withheld — OVERSEER must delegate to RECON for all code perception.
      args.push(
        "--allowedTools",
        [
          // Onboarding — only allowed so OVERSEER can trigger first-contact onboard
          "mcp__liquid-shadow__shadow_recon_onboard",
          // Ops — missions, planning, logging, synthesis (OVERSEER's own domain)
          "mcp__liquid-shadow__shadow_ops_plan",
          "mcp__liquid-shadow__shadow_ops_track",
          "mcp__liquid-shadow__shadow_ops_log",
          "mcp__liquid-shadow__shadow_ops_briefing",
          "mcp__liquid-shadow__shadow_ops_synthesize",
          "mcp__liquid-shadow__shadow_ops_chronicle",
          "mcp__liquid-shadow__shadow_ops_crystallize",
          "mcp__liquid-shadow__shadow_ops_context",
          "mcp__liquid-shadow__shadow_ops_health",
          "mcp__liquid-shadow__shadow_ops_graph",
          "mcp__liquid-shadow__shadow_ops_dispatch_plan",
          "mcp__liquid-shadow__shadow_ops_claim",
          "mcp__liquid-shadow__shadow_ops_release",
          "mcp__liquid-shadow__shadow_ops_handoff_read",
          "mcp__liquid-shadow__shadow_working_set_check",
          "mcp__liquid-shadow__shadow_sync_trace",
          "mcp__liquid-shadow__shadow_sync_index",
          "mcp__liquid-shadow__shadow_sync_repair",
          "mcp__liquid-shadow__shadow_workspace_list",
          "mcp__liquid-shadow__shadow_workspace_link",
          "mcp__liquid-shadow__shadow_workspace_fuse",
          // Unit dispatchers — the only way to do investigation or implementation
          "mcp__liquid-ops__recon",
          "mcp__liquid-ops__engineer",
          "mcp__liquid-ops__dispatch_wave",
          "mcp__liquid-ops__reset_session",
          "mcp__liquid-ops__job_status",
        ].join(","),
      );

      if (systemPrompt) {
        args.push("--system-prompt", systemPrompt);
      }

      const bin = config.binaryPath || "claude";
      const allowedToolsArg = args[args.indexOf("--allowedTools") + 1] ?? "";
      console.log(
        `[Orchestrator] Spawning ${bin} [${config.unit}] in ${repoPath} | tools: ${allowedToolsArg.split(",").length} allowed`,
      );
      this.process = spawn(bin, args, { cwd: repoPath, env: spawnEnv });

      // Write first message as stream-json input line, keep stdin open for future turns
      this.writeMessage(prompt);

      // Capture session ID from stream-json output and persist it
      // The session_id appears early as: { "type": "system", "session_id": "<uuid>" }
      const unit = config.unit;
      this.process.stdout.on("data", (data: Buffer) => {
        const lines = data.toString().split("\n");
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            // Catch session ID
            if (parsed.type === "system" && parsed.session_id) {
              saveSessionId(repoPath, unit, parsed.session_id);
              console.log(
                `[Orchestrator] Captured session ID for [${unit}]: ${parsed.session_id}`,
              );
            }
            // Catch token usage (from the 'result' event at message end)
            if (parsed.type === "result" && parsed.usage) {
              const total =
                (parsed.usage.input_tokens || 0) +
                (parsed.usage.output_tokens || 0) +
                (parsed.usage.cache_read_input_tokens || 0);
              const window =
                parsed.modelUsage?.[parsed.model]?.contextWindow || 200000;
              updateSessionTokens(repoPath, unit, total, window);
              console.log(
                `[Orchestrator] Updated usage for [${unit}]: ${total} tokens`,
              );
            }
          } catch {
            // Non-JSON line — ignore
          }
        }
      });

      // On exit, non-OVERSEER units are considered complete.
      this.process.on("close", () => {
        // OVERSEER continuity is explicitly reset via mcp__liquid-ops__reset_session.
        if (unit.toUpperCase() !== "OVERSEER") {
          markSessionDone(repoPath, unit);
        }
      });
    }

    this.process!.stdout.on("data", (data) => {
      this.emit("output", data.toString());
    });

    this.process!.stderr.on("data", (data) => {
      this.emit("error", data.toString());
    });

    this.process!.on("close", (code) => {
      this.emit("done", code);
    });
  }

  public writeMessage(content: string): void {
    if (!this.process) throw new Error("Process not started");
    const line = JSON.stringify({
      type: "user",
      message: { role: "user", content },
      session_id: "default",
      parent_tool_use_id: null,
    });
    this.process.stdin.write(line + "\n");
  }

  public async kill(gracePeriodMs = 5_000): Promise<void> {
    const proc = this.process;
    if (!proc) return;
    if (proc.exitCode !== null) return;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let killTimer: NodeJS.Timeout | null = null;

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (killTimer) {
          clearTimeout(killTimer);
          killTimer = null;
        }
        proc.removeListener("close", onClose);
        if (error) {
          reject(error);
          return;
        }
        resolve();
      };

      const onClose = () => finish();
      proc.once("close", onClose);

      try {
        const sent = proc.kill("SIGTERM");
        if (!sent) {
          finish();
          return;
        }
      } catch (error) {
        const code =
          typeof error === "object" && error && "code" in error
            ? String((error as { code?: string }).code)
            : "";
        if (code === "ESRCH") {
          finish();
          return;
        }
        finish(error instanceof Error ? error : new Error(String(error)));
        return;
      }

      killTimer = setTimeout(() => {
        try {
          proc.kill("SIGKILL");
        } catch {
          // Ignore: process may already have exited.
        }
      }, gracePeriodMs);
    });
  }
}

export class AgentOrchestrator {
  private static instance: AgentOrchestrator;
  private activeProcesses = new Map<string, AgentProcess>();
  /** Maps repoPath → running OVERSEER job ID (for detecting a live OVERSEER) */
  private overseerByRepo = new Map<string, string>();

  private constructor() {
    // Preserve recent job history, but fail orphaned running jobs from a prior server process.
    markRunningJobsAsOrphaned("Server restarted — job orphaned");
    pruneStaleJobs();
  }

  public static getInstance() {
    if (!AgentOrchestrator.instance) {
      AgentOrchestrator.instance = new AgentOrchestrator();
    }
    return AgentOrchestrator.instance;
  }

  public createProcess(
    id: string,
    meta?: {
      unit: string;
      repoPath: string;
      runtime?: AgentConfig["runtime"];
    },
  ): AgentProcess {
    const proc = new AgentProcess(id);
    if (meta) {
      proc.meta = {
        unit: meta.unit.toUpperCase(),
        repoPath: meta.repoPath,
        runtime: meta.runtime,
      };
      proc.startedAt = Date.now();
      // Track in persistent logical job table
      trackJob({
        jobId: id,
        unit: proc.meta.unit,
        repoPath: proc.meta.repoPath,
        startedAt: proc.startedAt,
      });

      // Track active OVERSEER per repo
      if (proc.meta.unit === "OVERSEER") {
        this.overseerByRepo.set(meta.repoPath, id);
      }
    }
    this.activeProcesses.set(id, proc);

    proc.on("done", () => {
      this.activeProcesses.delete(id);
      if (meta?.unit.toUpperCase() === "OVERSEER") {
        // Only clear if this specific job was the tracked one
        if (this.overseerByRepo.get(meta.repoPath) === id) {
          this.overseerByRepo.delete(meta.repoPath);
        }
      }
    });

    return proc;
  }

  public getProcess(id: string): AgentProcess | undefined {
    return this.activeProcesses.get(id);
  }

  /** Returns the active OVERSEER process for a given repoPath, if still running. */
  public getOverseerProcess(repoPath: string): AgentProcess | undefined {
    const id = this.overseerByRepo.get(repoPath);
    return id ? this.activeProcesses.get(id) : undefined;
  }

  /** Returns all logically active jobs from the persistent registry. */
  public getActiveJobs(): ActiveJobInfo[] {
    return getActiveJobsSnapshot() as ActiveJobInfo[];
  }
}
