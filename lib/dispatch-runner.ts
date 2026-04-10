import crypto from "node:crypto";
import type { AgentConfig } from "./orchestrator";
import { runSwarm } from "./swarm";
import { recordJobCompletion, trackJob } from "./session-registry";
import {
  appendOutputMeta,
  normalizeToolName,
  type JobOutputMeta,
} from "./job-output-meta";

const IMMEDIATE_SPAWN_FAILURE_WINDOW_MS = 2_000;

export interface DispatchBackgroundOptions {
  unit: string;
  repoPath: string;
  directive: string;
  missionId?: number;
  agentConfigs?: AgentConfig[];
  jobId?: string;
}

export function createJobId(unit: string): string {
  return `${unit.toLowerCase()}-${crypto.randomBytes(4).toString("hex")}`;
}

function normalizeMissionDirective(
  directive: string,
  missionId?: number,
): string {
  if (!missionId) return directive;
  if (/^\s*Mission #\d+:/i.test(directive)) return directive;
  return `Mission #${missionId}: ${directive}`;
}

export function dispatchUnitBackground({
  unit,
  repoPath,
  directive,
  missionId,
  agentConfigs,
  jobId,
}: DispatchBackgroundOptions): { jobId: string; directive: string } {
  const resolvedJobId = jobId ?? createJobId(unit);
  const resolvedDirective = normalizeMissionDirective(directive, missionId);
  const backgroundRun = runSwarmBackground({
    unit,
    repoPath,
    directive: resolvedDirective,
    missionId,
    jobId: resolvedJobId,
    agentConfigs,
  });

  void Promise.race([
    backgroundRun,
    new Promise<void>((resolve) => {
      setTimeout(resolve, IMMEDIATE_SPAWN_FAILURE_WINDOW_MS);
    }),
  ]).catch((error) => {
    console.error(error);
    const message = error instanceof Error ? error.message : String(error);
    const now = Date.now();
    try {
      trackJob({
        jobId: resolvedJobId,
        unit,
        repoPath,
        missionId,
        startedAt: now,
        status: "failed",
        output: message,
        completedAt: now,
      });
      recordJobCompletion(resolvedJobId, "failed", message);
    } catch (registryError) {
      console.error(
        "[dispatch-runner] Failed to persist immediate spawn failure:",
        registryError,
      );
    }
  });

  // Keep a late catch to avoid unhandled rejections if a runtime throws after
  // the immediate spawn window.
  void backgroundRun.catch((error) => {
    console.error(error);
  });

  return { jobId: resolvedJobId, directive: resolvedDirective };
}

interface RunSwarmBackgroundOptions {
  unit: string;
  repoPath: string;
  directive: string;
  jobId: string;
  missionId?: number;
  agentConfigs?: AgentConfig[];
}

async function runSwarmBackground({
  unit,
  repoPath,
  directive,
  jobId,
  missionId,
  agentConfigs,
}: RunSwarmBackgroundOptions): Promise<void> {
  let output = "";
  let handoffCalls = 0;
  const seenTools = new Set<string>();
  const upperUnit = unit.toUpperCase();
  const handoffRequired =
    Number.isInteger(missionId) &&
    (upperUnit === "RECON" || upperUnit === "ENGINEER");

  const startedAt = Date.now();
  trackJob({
    jobId,
    unit,
    repoPath,
    missionId,
    startedAt,
    status: "running",
  });

  try {
    const defaultConfigs = [
      {
        unit: "OVERSEER",
        runtime: "claude" as const,
        permissionMode: "bypassPermissions" as const,
      },
      { unit: "RECON", runtime: "codex" as const },
      { unit: "ENGINEER", runtime: "codex" as const },
    ];

    await runSwarm({
      repoPath,
      agentConfigs: agentConfigs ?? defaultConfigs,
      initialUnit: unit,
      prompt: directive,
      sessionId: jobId,
      autoPilot: true,
      onEvent: (event) => {
        if (event.type === "text" && event.content) {
          output += event.content;
        } else if (event.type === "tool" && event.tool) {
          const rawName =
            typeof event.tool === "string"
              ? event.tool
              : ((event.tool as { name?: string }).name ?? "");
          if (rawName) {
            const normalized = normalizeToolName(rawName);
            seenTools.add(normalized);
            if (normalized === "shadow_ops_handoff") {
              handoffCalls += 1;
            }
          }
        } else if (event.type === "tool_result" && event.resultPayload) {
          try {
            output += `${JSON.stringify(event.resultPayload, null, 2)}\n`;
          } catch {
            // Best effort only.
          }
        }
      },
    });

    const handoffMeta: JobOutputMeta = {
      version: 1,
      handoff: {
        required: handoffRequired,
        written: handoffCalls > 0,
        unit: upperUnit,
        missionId,
        calls: handoffCalls,
      },
    };

    const body = output.slice(-9000);
    const withMeta = appendOutputMeta(body, handoffMeta).slice(-10_000);

    if (handoffRequired && handoffCalls === 0) {
      const reason =
        `[handoff_contract] Missing shadow_ops_handoff for mission-bound ${upperUnit} run.` +
        ` Mission #${missionId}. Tools seen: ${[...seenTools].join(", ") || "none"}.`;
      recordJobCompletion(jobId, "failed", `${withMeta}\n${reason}`);
      return;
    }

    recordJobCompletion(jobId, "completed", withMeta);
  } catch (error) {
    console.error(`Unit ${unit} failed:`, error);
    recordJobCompletion(
      jobId,
      "failed",
      error instanceof Error ? error.message : String(error),
    );
  }
}
