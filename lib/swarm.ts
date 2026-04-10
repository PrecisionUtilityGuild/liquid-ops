import { AgentOrchestrator, type AgentConfig } from "./orchestrator";
import { buildSystemPrompt } from "./system-prompts";
import { saveSessionId, updateSessionTokens } from "./session-registry";

export interface SwarmEvent {
  type:
    | "unit_change"
    | "text"
    | "tool"
    | "tool_result"
    | "error"
    | "done"
    | "recon_activity"
    | "session_id";
  unit?: string;
  content?: string;
  tool?: unknown;
  code?: number | null;
  // recon_activity fields
  activity?: string;
  // session_id fields
  sessionId?: string;
  // tool_result fields (for Data Cards)
  sourceTool?: string;
  resultPayload?: unknown;
  // job tracking
  jobId?: string;
}

export interface SwarmOptions {
  repoPath: string;
  agentConfigs: AgentConfig[];
  initialUnit: string;
  prompt: string;
  onEvent: (event: SwarmEvent) => void;
  /** When true, OVERSEER chains units automatically without asking the user for approval */
  autoPilot?: boolean;
  /** Abort signal propagated from request lifecycle/timeouts. */
  signal?: AbortSignal;
  /** Custom session ID for tracing/abort lookup (used to inject jobId) */
  sessionId?: string;
}

// ── Data Card tools ───────────────────────────────────────────────────────────
// These tool results get emitted as tool_result events so the client can render
// them as Tactical Data Cards instead of plain text bubbles.

const DATA_CARD_TOOLS = new Set([
  "mcp__liquid-shadow__shadow_ops_briefing",
  "mcp__liquid-shadow__shadow_ops_context",
  "mcp__liquid-shadow__shadow_recon_topography",
  "mcp__liquid-shadow__shadow_recon_hologram",
  "mcp__liquid-shadow__shadow_recon_scout",
  "mcp__liquid-shadow__shadow_ops_chronicle",
]);

function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// Resolve AgentConfig for a unit, falling back to claude/bypassPermissions
function resolveConfig(agentConfigs: AgentConfig[], unit: string): AgentConfig {
  const resolved =
    agentConfigs.find((c) => c.unit.toUpperCase() === unit.toUpperCase()) ?? {
      unit,
      runtime: "claude",
      permissionMode: "bypassPermissions",
    };

  if (
    unit.toUpperCase() === "OVERSEER" &&
    resolved.runtime === "codex" &&
    !resolved.model
  ) {
    return { ...resolved, model: "gpt-5.4" };
  }

  return resolved;
}

const overseerTurnLocks = new Map<string, Promise<void>>();

/**
 * Attach to an already-running OVERSEER process for a new user turn.
 * Writes the message to stdin, streams output until the `result` event,
 * then resolves without killing the process.
 */
async function attachToLiveOverseer(
  agent: import("./orchestrator").AgentProcess,
  options: Pick<SwarmOptions, "prompt" | "onEvent" | "signal"> & {
    unit: string;
    sessionId: string;
  },
): Promise<void> {
  const { prompt, onEvent, signal, unit, sessionId } = options;

  const ledger = { toolsUsed: [] as string[] };
  const collectingOnEvent: SwarmOptions["onEvent"] = (event) => {
    if (event.type === "tool" && event.tool) {
      const name = (event.tool as { name?: string }).name;
      if (name && !ledger.toolsUsed.includes(name)) ledger.toolsUsed.push(name);
    }
    onEvent(event);
  };

  collectingOnEvent({ type: "unit_change", unit, jobId: sessionId });

  if (signal?.aborted)
    throw signal.reason instanceof Error ? signal.reason : new Error("Aborted");

  let abortListener: (() => void) | undefined;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let didAbort = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      agent.removeListener("output", onOutput);
      agent.removeListener("done", onDone);
      if (abortListener) signal?.removeEventListener("abort", abortListener);
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    };

    const handleAbort = () => {
      didAbort = true;
      // Don't kill the process — just stop listening for this turn
      finish();
    };
    abortListener = handleAbort;
    signal?.addEventListener("abort", handleAbort, { once: true });

    const onOutput = (chunk: string) => {
      const lines = chunk.split("\n");
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const data = JSON.parse(line);
          parseClaudeEvent(data, unit, ledger, collectingOnEvent);
          if (data.type === "result") {
            collectingOnEvent({ type: "done", code: 0 });
            finish();
            return;
          }
        } catch {
          /* non-JSON line */
        }
      }
    };

    const onDone = (code: number | null) => {
      if (didAbort) {
        finish();
        return;
      }
      collectingOnEvent({ type: "done", code });
      if (code !== 0 && code !== null) {
        finish(new Error(`OVERSEER exited with code ${code}`));
      } else {
        finish();
      }
    };

    agent.on("output", onOutput);
    agent.on("done", onDone);

    // Send the new user turn
    agent.writeMessage(prompt);
  });
}

/**
 * Parse a Claude stream-json event and emit SwarmEvents via collectingOnEvent.
 * Extracted so both the spawn path and attach path share the same logic.
 *
 * NOTE: This handler is specific to the Claude/OVERSEER runtime.
 * When runSwarm is executing a Codex unit (RECON/ENGINEER), the incoming 'data'
 * objects (item.started, etc.) will not match any of these Claude-specific
 * patterns and will simply pass through with no effect.
 */
interface ClaudeBlock {
  type: string;
  text?: string;
  name?: string;
  input?: Record<string, unknown>;
  content?: string | Array<{ type: string; text?: string }>;
}

function parseClaudeEvent(
  data: Record<string, unknown>,
  unit: string,
  ledger: { toolsUsed: string[] },
  collectingOnEvent: SwarmOptions["onEvent"],
) {
  if (data.type === "system" && data.subtype === "init" && data.session_id) {
    collectingOnEvent({
      type: "session_id",
      sessionId: data.session_id as string,
    });
  }

  if (
    data.type === "assistant" &&
    (data.message as { content?: ClaudeBlock[] })?.content
  ) {
    for (const block of (data.message as { content: ClaudeBlock[] }).content) {
      if (block.type === "text" && block.text) {
        collectingOnEvent({ type: "text", content: block.text, unit });
      } else if (block.type === "tool_use" && block.name) {
        const toolName: string = block.name;
        const jobId = `${toolName}-${Date.now()}`;

        if (toolName.endsWith("__recon")) {
          collectingOnEvent({ type: "unit_change", unit: "RECON", jobId });
        } else if (toolName.endsWith("__engineer")) {
          collectingOnEvent({ type: "unit_change", unit: "ENGINEER", jobId });
        }

        collectingOnEvent({
          type: "tool",
          tool: { name: toolName },
          unit,
          jobId,
        });
        if (!ledger.toolsUsed.includes(toolName))
          ledger.toolsUsed.push(toolName);
      }
    }
  }

  if (
    data.type === "user" &&
    (data.message as { content?: ClaudeBlock[] })?.content
  ) {
    for (const block of (data.message as { content: ClaudeBlock[] }).content) {
      if (block.type === "tool_result") {
        const lastTool = ledger.toolsUsed[ledger.toolsUsed.length - 1] ?? "";
        const isSystemTool =
          lastTool.endsWith("__recon") || lastTool.endsWith("__engineer");
        collectingOnEvent({ type: "unit_change", unit });
        if (!isSystemTool && DATA_CARD_TOOLS.has(lastTool)) {
          const content = Array.isArray(block.content)
            ? block.content.map((c: { text?: string }) => c.text ?? "").join("")
            : (block.content ?? "");
          collectingOnEvent({
            type: "tool_result",
            unit,
            sourceTool: lastTool,
            resultPayload: tryParseJson(content),
          });
        }
      }
    }
  }

  if (data.type === "result") {
    collectingOnEvent({ type: "unit_change", unit });
  }
}

/**
 * Run the swarm. OVERSEER can run as Claude (persistent stdin session) or
 * Codex/Gemini (one-shot with resume/session continuity).
 * RECON and ENGINEER are invoked by OVERSEER via MCP tool calls to liquid-ops-mcp,
 * which spawns Codex subprocesses internally and returns their output.
 *
 * If OVERSEER is already running for this repo, attaches to the live process
 * for the new turn instead of spawning a new one.
 */
export async function runSwarm(options: SwarmOptions): Promise<void> {
  const {
    repoPath,
    agentConfigs,
    initialUnit,
    prompt,
    onEvent,
    autoPilot = false,
    signal,
  } = options;

  // Track tool usage for data card detection
  const ledger = {
    toolsUsed: [] as string[],
  };

  const collectingOnEvent: SwarmOptions["onEvent"] = (event) => {
    if (event.type === "tool" && event.tool) {
      const name = (event.tool as { name?: string }).name;
      if (name && !ledger.toolsUsed.includes(name)) ledger.toolsUsed.push(name);
    }
    onEvent(event);
  };

  const unit = initialUnit;
  const orchestrator = AgentOrchestrator.getInstance();
  const sessionId = options.sessionId ?? `swarm-${unit}-${Date.now()}`;
  const config = resolveConfig(agentConfigs, unit);

  // If OVERSEER is already running for this repo as Claude, attach to it instead
  // of spawning. Codex/Gemini overseer runs are one-shot and use resume IDs.
  if (unit.toUpperCase() === "OVERSEER" && config.runtime === "claude") {
    const liveOverseer = orchestrator.getOverseerProcess(repoPath);
    if (liveOverseer && (liveOverseer.meta.runtime ?? "claude") === "claude") {
      console.log(`[Swarm] Attaching to live OVERSEER for ${repoPath}`);
      collectingOnEvent({ type: "session_id", sessionId });
      const previousTurn = overseerTurnLocks.get(repoPath) ?? Promise.resolve();
      const currentTurn = previousTurn.then(() =>
        attachToLiveOverseer(liveOverseer, {
          prompt,
          onEvent,
          signal,
          unit,
          sessionId,
        }),
      );
      const lockValue = currentTurn.catch(() => {});
      overseerTurnLocks.set(repoPath, lockValue);
      try {
        await currentTurn;
      } finally {
        if (overseerTurnLocks.get(repoPath) === lockValue) {
          overseerTurnLocks.delete(repoPath);
        }
      }
      return;
    }
  }

  const agent = orchestrator.createProcess(sessionId, {
    unit,
    repoPath,
    runtime: config.runtime,
  });

  collectingOnEvent({ type: "session_id", sessionId });
  collectingOnEvent({ type: "unit_change", unit, jobId: sessionId });

  // Semantic pre-loader — enrich OVERSEER's context with past decisions
  let enrichmentContext: string | undefined;
  try {
    const shadow = await import(
      /* webpackIgnore: true */ "@precisionutilityguild/liquid-shadow"
    );
    const vec = await (
      shadow as { generateEmbedding: (p: string) => Promise<number[]> }
    ).generateEmbedding(prompt);
    if (vec) {
      const factory = (
        shadow as {
          RepositoryFactory: {
            getInstance: (p: string) => {
              intentLogs: {
                findSemanticMatches: (
                  v: number[],
                  l: number,
                ) => Promise<Array<{ type: string; content: string }>>;
              };
            };
          };
        }
      ).RepositoryFactory;
      const repos = factory.getInstance(repoPath);
      const matches = await repos.intentLogs.findSemanticMatches(vec, 5);
      if (matches && matches.length > 0) {
        enrichmentContext = matches
          .map((m) => `- [${m.type}] ${m.content}`)
          .join("\n");
      }
    }
  } catch {
    // Graceful fallback: skip enrichment silently
  }

  if (signal?.aborted) {
    const abortErr =
      signal.reason instanceof Error
        ? signal.reason
        : new Error("Request aborted before runSwarm start");
    throw abortErr;
  }

  let abortListener: (() => void) | undefined;
  await new Promise<void>((resolve, reject) => {
    let didAbort = false;
    const handleAbort = () => {
      didAbort = true;
      void agent.kill();
      const abortErr =
        signal?.reason instanceof Error
          ? signal.reason
          : new Error("Request aborted");
      reject(abortErr);
    };
    abortListener = handleAbort;
    signal?.addEventListener("abort", handleAbort, { once: true });

    agent.on("output", (chunk: string) => {
      const lines = chunk.split("\n");
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const data = JSON.parse(line);

          // ── Codex parser (all codex runtime units, including OVERSEER) ─────────
          // When runSwarm calls codex exec --json, the subprocess emits item.started
          // / item.completed events. This parser handles those.
          // It does not fire for Claude/Gemini events.
          //
          // codex exec --json emits:
          //   { type: 'thread.started', thread_id }
          //   { type: 'turn.started' }
          //   { type: 'item.started',   item: { id, type, name?, command? } }
          //   { type: 'item.completed', item: { id, type, text?, name?, command?, aggregated_output? } }
          //   { type: 'turn.completed', usage }
          // item.type: 'reasoning' | 'agent_message' | 'call_tool' | 'command_execution'

          if (data.type === "thread.started" && data.thread_id) {
            const threadId = String(data.thread_id);
            if (unit.toUpperCase() === "OVERSEER") {
              saveSessionId(repoPath, unit, threadId);
            }
          }

          if (data.type === "item.started" && data.item) {
            const { type: itemType, name: toolName, command } = data.item;
            if (itemType === "call_tool" && toolName) {
              const jobId = `${toolName}-${Date.now()}`;
              if (toolName.endsWith("__recon")) {
                collectingOnEvent({
                  type: "unit_change",
                  unit: "RECON",
                  jobId,
                });
              } else if (toolName.endsWith("__engineer")) {
                collectingOnEvent({
                  type: "unit_change",
                  unit: "ENGINEER",
                  jobId,
                });
              }
              collectingOnEvent({
                type: "tool",
                tool: { name: toolName },
                unit,
                jobId,
              });
            } else if (itemType === "command_execution" && command) {
              collectingOnEvent({
                type: "tool",
                tool: { name: `shell: ${command}` },
                unit,
              });
            }
          }

          if (data.type === "item.completed" && data.item) {
            const {
              type: itemType,
              text,
              name: toolName,
              aggregated_output,
            } = data.item;
            if (itemType === "reasoning" && text) {
              collectingOnEvent({ type: "text", content: `> ${text}\n`, unit });
            } else if (itemType === "agent_message" && text) {
              collectingOnEvent({ type: "text", content: text, unit });
            } else if (itemType === "call_tool" && toolName) {
              if (DATA_CARD_TOOLS.has(toolName)) {
                collectingOnEvent({
                  type: "tool_result",
                  unit,
                  sourceTool: toolName,
                  resultPayload: tryParseJson(aggregated_output ?? ""),
                });
              }
              collectingOnEvent({ type: "unit_change", unit });
            } else if (itemType === "command_execution") {
              collectingOnEvent({ type: "unit_change", unit });
            }
          }

          if (
            data.type === "turn.completed" &&
            unit.toUpperCase() === "OVERSEER" &&
            data.usage &&
            typeof data.usage === "object"
          ) {
            const usage = data.usage as Record<string, unknown>;
            const input = Number(
              usage.input_tokens ?? usage.inputTokens ?? usage.input ?? 0,
            );
            const output = Number(
              usage.output_tokens ?? usage.outputTokens ?? usage.output ?? 0,
            );
            const cacheRead = Number(
              usage.cache_read_input_tokens ?? usage.cacheReadInputTokens ?? 0,
            );
            const total = input + output + cacheRead;
            if (Number.isFinite(total) && total > 0) {
              updateSessionTokens(repoPath, unit, total, 200000);
            }
          }

          // ── Gemini parser (RECON/ENGINEER when runtime='gemini') ──────────────
          // gemini -o stream-json emits NDJSON lines:
          //   { type: 'init',        session_id, model }
          //   { type: 'message',     role: 'user'|'assistant', content, delta?: true }
          //   { type: 'tool_use',    tool_name, tool_id, parameters }
          //   { type: 'tool_result', tool_id, status: 'success'|'error', output? }
          //   { type: 'result',      status: 'success'|'error', stats }
          // Non-Gemini events (Codex item.*, Claude assistant/*) won't match — harmless passthrough.

          if (
            data.type === "message" &&
            data.role === "assistant" &&
            data.content
          ) {
            collectingOnEvent({
              type: "text",
              content: data.content as string,
              unit,
            });
          }

          if (data.type === "tool_use" && data.tool_name) {
            const toolName = data.tool_name as string;
            const jobId = `${toolName}-${Date.now()}`;
            collectingOnEvent({
              type: "tool",
              tool: { name: toolName },
              unit,
              jobId,
            });
          }

          // ── Claude parser ────────────────────────────────────────────────────────
          // Claude events may occur for OVERSEER or any unit configured with runtime=claude.
          // For Codex/Gemini units, the event types simply won't match — harmless passthrough.
          //
          // claude --input-format=stream-json --output-format=stream-json --verbose emits:
          //   { type: 'system',    subtype: 'init', session_id, tools[], mcp_servers[] }
          //   { type: 'assistant', message: { content: [{ type:'text'|'tool_use', text?, name?, input? }] } }
          //   { type: 'user',      message: { content: [{ type:'tool_result', tool_use_id, content }] } }
          //   { type: 'result',    subtype: 'success'|'error', result, session_id }
          parseClaudeEvent(data, unit, ledger, collectingOnEvent);

          // For Claude OVERSEER (persistent), resolve on result without waiting for process exit.
          if (
            data.type === "result" &&
            unit.toUpperCase() === "OVERSEER" &&
            config.runtime === "claude"
          ) {
            collectingOnEvent({ type: "done", code: 0 });
            resolve();
            return;
          }
        } catch {
          // Non-JSON line — ignore
        }
      }
    });

    agent.on("error", (err: string) => {
      const lines = err.split("\n");
      const fatalLines: string[] = [];
      for (const line of lines) {
        if (!line.trim()) continue;
        if (line.includes("[liquid-ops]")) {
          console.log("MCP Server log:", line);
        } else {
          fatalLines.push(line);
        }
      }
      if (fatalLines.length > 0) {
        collectingOnEvent({
          type: "error",
          content: fatalLines.join("\n"),
          unit,
        });
      }
    });

    agent.on("done", (code: number | null) => {
      collectingOnEvent({ type: "done", code });
      if (didAbort) {
        resolve();
      } else if (code !== 0 && code !== null) {
        reject(new Error(`${unit} exited with code ${code}`));
      } else {
        resolve();
      }
    });

    const systemPrompt = buildSystemPrompt(
      unit,
      repoPath,
      enrichmentContext,
      autoPilot,
    );

    agent
      .start({
        config,
        prompt,
        repoPath,
        systemPrompt,
        agentConfigs,
      })
      .catch(reject);
  }).finally(() => {
    if (abortListener) {
      signal?.removeEventListener("abort", abortListener);
    }
  });
}
