import { NextRequest } from "next/server";
import { AgentOrchestrator } from "../../../../lib/orchestrator";
import { pruneStaleJobs } from "../../../../lib/session-registry";

export const dynamic = "force-dynamic";
const PRUNE_INTERVAL_MS = 10 * 60 * 1000;
let lastPrunedAt = 0;

/**
 * GET /api/ai/jobs
 *
 * SSE endpoint that streams a heartbeat every 2 seconds with the current
 * list of active agent processes (OVERSEER, RECON, ENGINEER, etc.).
 *
 * Each heartbeat payload:
 *   { type: 'jobs_snapshot', jobs: ActiveJobInfo[], ts: number }
 *
 * Clients use this to poll live job status without being in the main
 * orchestrate SSE stream — useful for FieldPersonnel / TelemetryPanel
 * to show spinners and uptime even after RECON/ENGINEER is dispatched.
 */
export function GET(req: NextRequest) {
  const orchestrator = AgentOrchestrator.getInstance();

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      const lastStatus = new Map<string, string>();

      const send = (data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      const tick = () => {
        if (closed) return;
        const now = Date.now();
        if (now - lastPrunedAt >= PRUNE_INTERVAL_MS) {
          pruneStaleJobs();
          lastPrunedAt = now;
        }
        const jobs = orchestrator.getActiveJobs();
        const ts = Date.now();

        // Send heartbeat snapshot
        send({ type: "jobs_snapshot", jobs, ts });

        // Detect completions
        const seenIds = new Set<string>();
        for (const job of jobs) {
          seenIds.add(job.jobId);
          const prev = lastStatus.get(job.jobId);
          if (
            prev === "running" &&
            (job.status === "completed" || job.status === "failed")
          ) {
            send({
              type: "job_completed",
              jobId: job.jobId,
              unit: job.unit,
              repoPath: job.repoPath,
              missionId: job.missionId,
              status: job.status,
              output: job.output,
              ts,
            });
          }
          lastStatus.set(job.jobId, job.status || "running");
        }
        // Prune completed/gone jobs from the Map to prevent unbounded growth
        for (const id of lastStatus.keys()) {
          if (!seenIds.has(id)) lastStatus.delete(id);
        }
      };

      // Initial tick
      tick();

      // Then tick every 2 seconds
      const interval = setInterval(tick, 2000);

      // Close housekeeping when client disconnects
      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          /* ignore */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
