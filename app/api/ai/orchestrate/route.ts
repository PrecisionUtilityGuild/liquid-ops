import { NextRequest, NextResponse } from "next/server";
import { runSwarm } from "../../../../lib/swarm";
import { getSession } from "../../../../lib/session-registry";
import { promises as fsp } from "fs";
import path from "path";
import os from "os";

type ErrorEnvelope = { error: string; code: string; detail?: string };

const ORCHESTRATE_TIMEOUT_MS = 120_000;
const LOG_FLUSH_DELAY_MS = 120;
const HEARTBEAT_INTERVAL_MS = 15_000;

function jsonError(
  status: number,
  error: string,
  code: string,
  detail?: string,
) {
  const payload: ErrorEnvelope = detail
    ? { error, code, detail }
    : { error, code };
  return NextResponse.json(payload, { status });
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const maybeErr = err as { name?: string; message?: string };
  return (
    maybeErr.name === "AbortError" ||
    maybeErr.message?.toLowerCase().includes("aborted") === true
  );
}

function getErrorDetail(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string") return err;
  return "Unknown error";
}

// ── Session logger ─────────────────────────────────────────────────────────────

function createSessionLogger(
  sessionId: string,
  userPrompt: string,
  repoPath: string,
) {
  const logDir = path.join(os.homedir(), ".liquid-ops", "sessions");
  const logFile = path.join(logDir, `${sessionId}.jsonl`);

  const pending: string[] = [];
  let flushing = false;
  let flushTimer: NodeJS.Timeout | null = null;
  let closed = false;

  const flush = async (): Promise<void> => {
    if (flushing || pending.length === 0) return;
    flushing = true;
    const batch = pending.splice(0, pending.length).join("");
    try {
      await fsp.appendFile(logFile, batch);
    } catch {
      // non-fatal
    } finally {
      flushing = false;
      if (pending.length > 0 && !closed) {
        flushTimer = setTimeout(() => {
          void flush();
        }, LOG_FLUSH_DELAY_MS);
      }
    }
  };

  const scheduleFlush = () => {
    if (flushTimer || closed) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, LOG_FLUSH_DELAY_MS);
  };

  const write = (entry: Record<string, unknown>) => {
    if (closed) return;
    pending.push(`${JSON.stringify({ t: Date.now(), ...entry })}\n`);
    scheduleFlush();
  };

  const close = async () => {
    if (closed) return;
    closed = true;
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    await flush();
  };

  const init = async () => {
    await fsp.mkdir(logDir, { recursive: true });

    const header = {
      type: "session_start",
      sessionId,
      repoPath,
      userPrompt,
      date: new Date().toISOString(),
    };
    write(header);
    await flush();
  };

  return {
    logFile,
    init,
    write,
    close,
  };
}

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const streamController = new AbortController();
  let heartbeatTimer: NodeJS.Timeout | null = null;
  const timeoutId = setTimeout(() => {
    streamController.abort(
      new Error(`Orchestration timed out after ${ORCHESTRATE_TIMEOUT_MS}ms`),
    );
  }, ORCHESTRATE_TIMEOUT_MS);

  const forwardRequestAbort = () => {
    streamController.abort(new Error("Client disconnected"));
  };
  req.signal.addEventListener("abort", forwardRequestAbort, { once: true });

  const teardownRequestHooks = () => {
    clearTimeout(timeoutId);
    req.signal.removeEventListener("abort", forwardRequestAbort);
  };

  try {
    const body = await req.json().catch(() => null);
    const {
      message,
      repoPath,
      unit = "OVERSEER",
      agentConfigs: clientConfigs,
      autoPilot = false,
    } = body ?? {};

    if (!message || !repoPath) {
      teardownRequestHooks();
      return jsonError(400, "Missing message or repoPath", "BAD_REQUEST");
    }

    const defaultConfigs = [
      {
        unit: "OVERSEER",
        runtime: "claude" as const,
        permissionMode: "bypassPermissions" as const,
      },
      { unit: "RECON", runtime: "codex" as const },
      { unit: "ENGINEER", runtime: "codex" as const },
    ];
    const agentConfigs = clientConfigs ?? defaultConfigs;

    // Use the existing OVERSEER session ID if one exists so all turns of the same
    // conversation append to a single persistent log file rather than creating a
    // new file per request.
    const existingSession = getSession(repoPath, "OVERSEER");
    const stableLogId = existingSession?.sessionId
      ? `overseer-${existingSession.sessionId}`
      : `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const logger = createSessionLogger(stableLogId, message, repoPath);
    await logger.init();

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let isClosed = false;
        let finalized = false;
        let lastEventAt = Date.now();

        const finalize = async () => {
          if (finalized) return;
          finalized = true;
          teardownRequestHooks();
          await logger.close();
        };

        const sendEvent = (data: unknown) => {
          if (isClosed) return;
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
            );
            lastEventAt = Date.now();
          } catch {
            isClosed = true;
          }
        };

        const safeClose = () => {
          if (isClosed) return;
          isClosed = true;
          if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
          }
          try {
            controller.close();
          } catch {
            // ignore
          }
          void finalize();
        };

        const onAbort = () => {
          safeClose();
        };

        streamController.signal.addEventListener("abort", onAbort, {
          once: true,
        });

        heartbeatTimer = setInterval(() => {
          if (isClosed) return;
          if (Date.now() - lastEventAt < HEARTBEAT_INTERVAL_MS) return;
          sendEvent({ type: "ping" });
        }, HEARTBEAT_INTERVAL_MS);

        try {
          const textBuffers: Record<string, string> = {};

          await runSwarm({
            repoPath,
            agentConfigs,
            initialUnit: unit,
            prompt: message,
            autoPilot,
            signal: streamController.signal,
            onEvent: (event) => {
              if (event.type === "session_id") {
                logger.write({
                  type: "session_id",
                  sessionId: event.sessionId,
                });
                sendEvent({ ...event, logFile: logger.logFile });
                return;
              }

              if (event.type === "unit_change") {
                for (const [u, text] of Object.entries(textBuffers)) {
                  if (text) {
                    logger.write({ type: "text", unit: u, content: text });
                    delete textBuffers[u];
                  }
                }
                logger.write({
                  type: "unit_change",
                  unit: event.unit,
                  jobId: event.jobId,
                });
              } else if (event.type === "text" && event.unit) {
                textBuffers[event.unit] =
                  (textBuffers[event.unit] ?? "") + (event.content ?? "");
              } else if (event.type === "tool") {
                const toolName =
                  typeof event.tool === "string"
                    ? event.tool
                    : ((event.tool as { name?: string })?.name ?? "");
                logger.write({
                  type: "tool",
                  unit: event.unit,
                  tool: toolName,
                });
              } else if (event.type === "error") {
                logger.write({
                  type: "error",
                  unit: event.unit,
                  content: event.content,
                });
              } else if (event.type === "done") {
                for (const [u, text] of Object.entries(textBuffers)) {
                  if (text)
                    logger.write({ type: "text", unit: u, content: text });
                }
                logger.write({ type: "session_end", code: event.code });
              }

              if (event.type === "done") {
                sendEvent(event);
                safeClose();
              } else {
                sendEvent(event);
              }
            },
          });
        } catch (err) {
          const detail = getErrorDetail(err);
          if (streamController.signal.aborted || isAbortError(err)) {
            const isTimeout = detail.toLowerCase().includes("timed out");
            sendEvent({
              type: "error",
              content: detail,
              code: isTimeout ? "ORCHESTRATE_TIMEOUT" : "REQUEST_ABORTED",
            });
          } else {
            sendEvent({
              type: "error",
              content: detail,
              code: "ORCHESTRATE_FAILED",
            });
          }
          safeClose();
        } finally {
          streamController.signal.removeEventListener("abort", onAbort);
          await logger.close();
        }
      },
      cancel(reason) {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (!streamController.signal.aborted) {
          streamController.abort(
            new Error(`SSE stream cancelled: ${String(reason ?? "unknown")}`),
          );
        }
        teardownRequestHooks();
        void logger.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    teardownRequestHooks();
    return jsonError(
      500,
      "Failed to start orchestration stream",
      "ORCHESTRATE_START_FAILED",
      getErrorDetail(err),
    );
  }
}
