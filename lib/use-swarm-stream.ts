import { useCallback, useRef } from "react";
import { useChatStore } from "../store/chat-store";
import { useGameStore, type UnitId } from "../store/game-store";
import { getUnitForTool } from "./chat-utils";
import type { ChatMessage, DataCardKind } from "./chat-types";
import type { AgentConfig } from "../store/project-store";

// Maps tool names → DataCardKind for tool_result events
const TOOL_CARD_KIND: Record<string, DataCardKind> = {
  "mcp__liquid-shadow__shadow_ops_briefing": "recon_briefing",
  "mcp__liquid-shadow__shadow_ops_context": "recon_briefing",
  "mcp__liquid-shadow__shadow_recon_topography": "recon_topography",
  "mcp__liquid-shadow__shadow_recon_hologram": "recon_hologram",
  "mcp__liquid-shadow__shadow_recon_scout": "recon_scout",
  "mcp__liquid-shadow__shadow_ops_chronicle": "recon_briefing",
  "mcp__liquid-shadow__shadow_ops_synthesize": "aar_scan",
};

// ── Hook input params ─────────────────────────────────────────────────────────

export interface UseSwarmStreamParams {
  projectId: string;
  repoPath: string;
  agentConfigs: AgentConfig[];
  autoPilot: boolean;
  aarEnabled?: boolean;
  onSessionId?: (sessionId: string, logFile?: string) => void;
  onDone?: () => void;
}

// ── Hook return ───────────────────────────────────────────────────────────────

export interface UseSwarmStreamReturn {
  send: (text: string, unit: string) => Promise<void>;
  abort: () => Promise<void>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Ensure a bubble for `unit` exists at the end of `msgs`.
 *  Returns a new array (pure) — does NOT mutate. */
function withBubble(
  msgs: ChatMessage[],
  unit: string,
  baseId: string,
): ChatMessage[] {
  // Look back through the messages to see if the unit already has an active bubble
  // We search backwards from the end
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.role === "assistant") {
      if (m.unit === unit) return msgs; // Found existing bubble for this unit, reuse it
      break; // Found a bubble for a DIFFERENT unit, we need a new one to keep order
    }
    // If we hit a user message, we must start a new bubble
    if (m.role === "user") break;
  }

  const newBubble: ChatMessage = {
    id: `${baseId}-${unit}-${Date.now()}`,
    role: "assistant",
    content: "",
    unit,
    toolCalls: [],
  };
  return [...msgs, newBubble];
}

/** Find the trailing assistant bubble for `unit` if one already exists.
 *  Does not create a bubble. Returns -1 when no reusable bubble is present. */
function findBubbleIndex(msgs: ChatMessage[], unit: string): number {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.role === "assistant") return m.unit === unit ? i : -1;
    if (m.role === "user") return -1;
  }
  return -1;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useSwarmStream({
  projectId,
  repoPath,
  agentConfigs,
  autoPilot,
  aarEnabled = false,
  onSessionId,
  onDone,
}: UseSwarmStreamParams): UseSwarmStreamReturn {
  const setMessages = useChatStore((s) => s.setMessages);
  const setSession = useChatStore((s) => s.setSession);
  const setUnitJobActive = useGameStore((s) => s.setUnitJobActive);
  const setUnitJobDone = useGameStore((s) => s.setUnitJobDone);
  const setAllUnitsStandby = useGameStore((s) => s.setAllUnitsStandby);

  // Track active reader so abort can cancel it
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(
    null,
  );
  const sessionIdRef = useRef<string | null>(null);
  // Track last unit that was active before done — used for AAR trigger
  const lastEngineerActiveRef = useRef(false);
  // Monotonic counter for unique message IDs within a session
  const seqRef = useRef(0);

  // Stable setter wrappers — avoids capturing stale projectId in closures
  const msgs = useCallback(
    (update: (prev: ChatMessage[]) => ChatMessage[]) => {
      setMessages(projectId, update);
    },
    [projectId, setMessages],
  );

  const session = useCallback(
    (update: Parameters<typeof setSession>[1]) => {
      setSession(projectId, update);
    },
    [projectId, setSession],
  );

  // ── send ──────────────────────────────────────────────────────────────────

  const send = useCallback(
    async (text: string, unit: string) => {
      const userMsgId = Date.now().toString();
      const assistantMsgId = (Date.now() + 1).toString();

      // Push user message + set streaming state in one write
      msgs((prev) => [...prev, { id: userMsgId, role: "user", content: text }]);
      const canonicalUnit = unit.toUpperCase() as UnitId;
      const initialJobId = `initial-${Date.now()}`;
      setUnitJobActive(canonicalUnit, initialJobId);
      session({
        status: "streaming",
        chatError: null,
        activeUnit: canonicalUnit,
        activeSessionId: null,
      });

      let currentBubbleUnit = unit;

      try {
        const response = await fetch("/api/ai/orchestrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            repoPath,
            unit,
            agentConfigs,
            autoPilot,
          }),
        });

        if (!response.ok) throw new Error(await response.text());
        const reader = response.body?.getReader();
        if (!reader) throw new Error("No reader available");
        readerRef.current = reader;

        const decoder = new TextDecoder();
        const activeJobsRef: Record<string, string> = {}; // unit -> activeJobId
        const uid = () => `${assistantMsgId}-${++seqRef.current}`;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          for (const line of chunk.split("\n\n")) {
            if (!line.startsWith("data: ")) continue;
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === "ping") continue;

              // ── session_id ──────────────────────────────────────────────
              if (data.type === "session_id") {
                sessionIdRef.current = data.sessionId;
                session({ activeSessionId: data.sessionId });
                onSessionId?.(data.sessionId, data.logFile);
                if (data.logFile) {
                  msgs((prev) => [
                    ...prev,
                    {
                      id: `evt-log-${uid()}`,
                      role: "event_unit",
                      unit: "SYSTEM",
                      _logFile: data.logFile,
                    },
                  ]);
                }

                // ── unit_change ────────────────────────────────────────────
              } else if (data.type === "unit_change") {
                const prevUnit = currentBubbleUnit;
                if (data.unit === "ENGINEER")
                  lastEngineerActiveRef.current = true;

                const jobId = data.jobId || data.sessionId || "default";
                setUnitJobActive(data.unit as UnitId, jobId);
                activeJobsRef[data.unit] = jobId;

                // Only update the bubble speaker when returning to the process owner (OVERSEER).
                // Dispatching RECON/ENGINEER/ANALYST is a job indicator — OVERSEER is still speaking.
                const DISPATCHED_UNITS = new Set([
                  "RECON",
                  "ENGINEER",
                  "ANALYST",
                ]);
                if (!DISPATCHED_UNITS.has(data.unit)) {
                  currentBubbleUnit = data.unit;
                }

                session({ activeUnit: data.unit });
                if (data.unit !== prevUnit) {
                  msgs((prev) => [
                    ...prev,
                    {
                      id: `evt-unit-${uid()}`,
                      role: "event_unit",
                      unit: data.unit,
                    },
                  ]);
                }

                // ── text ───────────────────────────────────────────────────
              } else if (data.type === "text") {
                session({ activeToolCall: null });
                msgs((prev) => {
                  const bubbled = withBubble(
                    prev,
                    currentBubbleUnit,
                    assistantMsgId,
                  );
                  const idx = bubbled.length - 1;
                  const updated = [...bubbled];
                  const last = updated[idx];
                  if (last.role !== "assistant") return updated;
                  updated[idx] = {
                    ...last,
                    content: last.content + data.content,
                  };
                  return updated;
                });

                // ── tool ───────────────────────────────────────────────────
              } else if (data.type === "tool") {
                const toolName: string =
                  typeof data.tool === "string"
                    ? data.tool
                    : ((data.tool as { name?: string })?.name ?? "");
                const toolUnit =
                  getUnitForTool(toolName) || (currentBubbleUnit as UnitId);

                const jobId = data.jobId || `${toolName}-${Date.now()}`;
                setUnitJobActive(toolUnit, jobId);
                activeJobsRef[toolUnit] = jobId;

                // Subprocess units (RECON, ENGINEER, ANALYST) never produce
                // streamed text — only emit the event_tool row, no bubble.
                const isSubprocess =
                  currentBubbleUnit === "RECON" ||
                  currentBubbleUnit === "ENGINEER" ||
                  currentBubbleUnit === "ANALYST";

                msgs((prev) => {
                  const withEvent: ChatMessage[] = [
                    ...prev,
                    {
                      id: `evt-tool-${uid()}`,
                      role: "event_tool",
                      unit: currentBubbleUnit,
                      toolName,
                    },
                  ];
                  if (isSubprocess) return withEvent;

                  // OVERSEER: only attach tool call counts to an existing bubble.
                  // Avoid creating empty "1 tool called" assistant bubbles.
                  const idx = findBubbleIndex(withEvent, currentBubbleUnit);
                  if (idx === -1) return withEvent;

                  const updated = [...withEvent];
                  const bubble = updated[idx];
                  if (bubble.role !== "assistant") return updated;
                  const newToolCalls = [...(bubble.toolCalls ?? []), toolName];
                  updated[idx] = { ...bubble, toolCalls: newToolCalls };
                  return updated;
                });
                // Update activeToolCall in session separately (non-message state)
                session({ activeToolCall: toolName });

                // ── tool_result (Data Card) ────────────────────────────────
              } else if (data.type === "tool_result") {
                const cardKind = TOOL_CARD_KIND[data.sourceTool ?? ""];
                if (cardKind) {
                  msgs((prev) => [
                    ...prev,
                    {
                      id: `card-${uid()}`,
                      role: "data_card",
                      cardKind,
                      unit: data.unit ?? currentBubbleUnit,
                      sourceTool: data.sourceTool ?? "",
                      payload: data.resultPayload,
                    },
                  ]);
                }

                const sourceUnit = data.unit || currentBubbleUnit;
                const jobIdToClear = activeJobsRef[sourceUnit];
                if (jobIdToClear) {
                  setUnitJobDone(sourceUnit as UnitId, jobIdToClear);
                  delete activeJobsRef[sourceUnit];
                }

                // ── error ──────────────────────────────────────────────────
              } else if (data.type === "error") {
                session({
                  activeToolCall: null,
                  chatError: new Error(data.content),
                  activeSessionId: null,
                });
                sessionIdRef.current = null;

                // ── done ───────────────────────────────────────────────────
              } else if (data.type === "done") {
                const engineerRan = lastEngineerActiveRef.current;
                lastEngineerActiveRef.current = false;
                session({
                  activeToolCall: null,
                  status: "idle",
                  activeSessionId: null,
                  activeUnit: "OVERSEER",
                });
                sessionIdRef.current = null;
                // Clear non-srv jobs from ALL units — unit_change events may have
                // added jobs to RECON/ENGINEER/ANALYST that aren't currentBubbleUnit.
                const allUnitIds: UnitId[] = [
                  "OVERSEER",
                  "RECON",
                  "ENGINEER",
                  "ANALYST",
                ];
                const jobState = useGameStore.getState().unitJobs;
                for (const u of allUnitIds) {
                  for (const j of jobState[u] ?? new Set()) {
                    if (!j.startsWith("srv-")) setUnitJobDone(u, j);
                  }
                }
                onDone?.();

                // AAR: auto-dispatch a RECON briefing if Engineer ran this session
                if (aarEnabled && engineerRan) {
                  msgs((prev) => [
                    ...prev,
                    {
                      id: `card-aar-${uid()}`,
                      role: "data_card",
                      cardKind: "aar_scan",
                      unit: "RECON",
                      sourceTool: "aar",
                      payload: { _pending: true },
                    },
                  ]);
                  // Fire a lightweight mission snapshot and update the card with results
                  fetch("/api/shadow/missions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      repoPath,
                      status: ["planned", "in-progress", "verifying"],
                    }),
                  })
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                      if (!data) return;
                      msgs((prev) =>
                        prev.map((m) =>
                          m.role === "data_card" &&
                          m.sourceTool === "aar" &&
                          (m.payload as Record<string, unknown>)?._pending
                            ? { ...m, payload: data }
                            : m,
                        ),
                      );
                    })
                    .catch(() => {});
                }
              }
            } catch {
              // Ignore SSE parse errors
            }
          }
        }
      } catch (err) {
        session({
          chatError: err instanceof Error ? err : new Error(String(err)),
          status: "idle",
          activeSessionId: null,
        });
        setAllUnitsStandby();
      } finally {
        readerRef.current = null;
      }
    },
    [
      repoPath,
      agentConfigs,
      autoPilot,
      aarEnabled,
      msgs,
      session,
      setUnitJobActive,
      setUnitJobDone,
      setAllUnitsStandby,
      onSessionId,
      onDone,
    ],
  );

  // ── abort ─────────────────────────────────────────────────────────────────

  const abort = useCallback(async () => {
    readerRef.current?.cancel();
    readerRef.current = null;
    const sid = sessionIdRef.current;
    sessionIdRef.current = null;
    lastEngineerActiveRef.current = false;

    // Clear non-srv jobs from ALL units on abort
    const allUnitIds: UnitId[] = ["OVERSEER", "RECON", "ENGINEER", "ANALYST"];
    const jobState = useGameStore.getState().unitJobs;
    for (const u of allUnitIds) {
      for (const j of jobState[u] ?? new Set()) {
        if (!j.startsWith("srv-")) setUnitJobDone(u, j);
      }
    }

    session({
      status: "idle",
      activeToolCall: null,
      activeSessionId: null,
      activeUnit: "OVERSEER",
    });

    if (sid) {
      await fetch("/api/ai/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid }),
      }).catch(() => {});
    }
  }, [session, setUnitJobDone]);

  return { send, abort };
}
