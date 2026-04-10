import { useEffect, useRef } from "react";
import { useGameStore, type UnitId } from "../store/game-store";
import { useChatStore } from "../store/chat-store";
import { useProjectStore } from "../store/project-store";
import { useReconStore } from "../store/recon-store";
import type { ChatMessage } from "../lib/chat-types";
import type { Mission } from "../lib/shadow-types";
import { parseOutputMeta } from "../lib/job-output-meta";

interface ActiveJobInfo {
  jobId: string;
  unit: string;
  repoPath: string;
  missionId?: number;
  startedAt: number;
  status?: string;
  output?: string;
}

interface JobsSnapshot {
  type: "jobs_snapshot";
  jobs: ActiveJobInfo[];
  ts: number;
}

interface JobCompletedEvent {
  type: "job_completed";
  jobId: string;
  unit: string;
  repoPath: string;
  missionId?: number;
  status: "completed" | "failed";
  output: string;
  ts: number;
}

interface DebouncedRefresh {
  timer?: ReturnType<typeof setTimeout>;
  resolvers: Array<() => void>;
}

const SRV_PREFIX = "srv-";
const VALID_UNITS: Set<string> = new Set([
  "OVERSEER",
  "RECON",
  "ENGINEER",
  "ANALYST",
]);
const BACKOFF_MS = [1000, 2000, 4000, 8000, 16000, 30000];
const ACTIVE_MISSION_STATUSES = new Set([
  "planned",
  "in-progress",
  "verifying",
  "suspended",
]);

function extractParentMissionId(output: string): number | undefined {
  const patterns = [
    /"parentMissionId"\s*:\s*(\d+)/i,
    /"parent_id"\s*:\s*(\d+)/i,
    /parent\s+mission\s*#\s*(\d+)/i,
  ];

  for (const pattern of patterns) {
    const match = output.match(pattern);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value)) return value;
  }

  return undefined;
}

function extractMissionIds(output: string): number[] {
  const ids = new Set<number>();
  const patterns = [
    /"missionId"\s*:\s*(\d+)/gi,
    /"mission_id"\s*:\s*(\d+)/gi,
    /Mission\s*#\s*(\d+)/gi,
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null = pattern.exec(output);
    while (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) ids.add(value);
      match = pattern.exec(output);
    }
  }

  return [...ids].sort((a, b) => a - b);
}

function deriveParentFromEventMission(
  missionId: number | undefined,
  activeMissions: Mission[],
): number | undefined {
  if (!Number.isInteger(missionId)) return undefined;

  const mission = activeMissions.find((item) => item.id === missionId);
  if (!mission) return undefined;

  if (mission.parent_id !== null) return mission.parent_id;

  const hasChildren = activeMissions.some(
    (item) => item.parent_id === mission.id,
  );
  return hasChildren ? mission.id : undefined;
}

function deriveRecentMissionTargets(
  activeMissions: Mission[],
  startedAt: number | undefined,
): { parentMissionId?: number; missionIds?: number[] } | undefined {
  if (startedAt === undefined) return undefined;

  const recent = activeMissions.filter(
    (mission) =>
      ACTIVE_MISSION_STATUSES.has(mission.status) &&
      mission.updated_at >= startedAt - 15_000,
  );

  if (recent.length === 0) return undefined;

  const parentIds = [
    ...new Set(recent.map((mission) => mission.parent_id)),
  ].filter((value): value is number => value !== null);

  if (parentIds.length === 1) {
    return { parentMissionId: parentIds[0] };
  }

  return {
    missionIds: recent.map((mission) => mission.id).sort((a, b) => a - b),
  };
}

export function useJobWatcher() {
  const setUnitJobActive = useGameStore((s) => s.setUnitJobActive);
  const setUnitJobDone = useGameStore((s) => s.setUnitJobDone);
  const setMessages = useChatStore((s) => s.setMessages);
  const addReconReport = useReconStore((s) => s.addReport);
  const setDispatchPlan = useReconStore((s) => s.setDispatchPlan);
  const markDispatchJobCompleted = useReconStore(
    (s) => s.markDispatchJobCompleted,
  );
  const refreshProjectByPath = useProjectStore((s) => s.refreshProjectByPath);

  // srvJobId → unitId for jobs currently tracked in the game store
  const trackedSrvJobs = useRef<Map<string, UnitId>>(new Map());
  const jobMetaById = useRef<
    Map<string, { startedAt: number; missionId?: number }>
  >(new Map());
  const retryCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceRef = useRef<EventSource | null>(null);
  const refreshTimers = useRef<Map<string, DebouncedRefresh>>(
    new Map(),
  );

  useEffect(() => {
    let cancelled = false;
    const trackedSrvJobsOnCleanup = trackedSrvJobs.current;
    const jobMetaByIdOnCleanup = jobMetaById.current;
    const refreshTimersOnCleanup = refreshTimers.current;

    const scheduleProjectRefresh = (repoPath: string): Promise<void> =>
      new Promise((resolve) => {
        const existingEntry = refreshTimers.current.get(repoPath);
        if (existingEntry) {
          if (existingEntry.timer) {
            clearTimeout(existingEntry.timer);
          }
          existingEntry.resolvers.push(resolve);
          existingEntry.timer = setTimeout(() => {
            void (async () => {
              refreshTimers.current.delete(repoPath);
              try {
                await refreshProjectByPath(repoPath);
              } finally {
                for (const done of existingEntry.resolvers) done();
              }
            })();
          }, 500);
          return;
        }

        const entry: DebouncedRefresh = { resolvers: [resolve] };
        entry.timer = setTimeout(() => {
          void (async () => {
            refreshTimers.current.delete(repoPath);
            try {
              await refreshProjectByPath(repoPath);
            } finally {
              for (const done of entry.resolvers) done();
            }
          })();
        }, 500);
        refreshTimers.current.set(repoPath, entry);
      });

    const connect = () => {
      if (cancelled) return;

      const source = new EventSource("/api/ai/jobs");
      sourceRef.current = source;

      source.onopen = () => {
        retryCount.current = 0;
      };

      source.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);

          if (data.type === "jobs_snapshot") {
            const snap = data as JobsSnapshot;

            // Build set of srvJobIds currently active in snapshot
            // Keyed by srvJobId (not unit) so multiple concurrent same-unit jobs are distinct
            const activeSrvIds = new Set<string>();

            for (const job of snap.jobs) {
              const unit = job.unit.toUpperCase();
              if (!VALID_UNITS.has(unit)) continue;

              jobMetaById.current.set(job.jobId, {
                startedAt: job.startedAt,
                missionId: job.missionId,
              });

              if (job.status && job.status !== "running") continue;

              const srvJobId = `${SRV_PREFIX}${job.jobId}`;
              activeSrvIds.add(srvJobId);

              // Register new jobs we haven't seen yet
              if (!trackedSrvJobs.current.has(srvJobId)) {
                setUnitJobActive(unit as UnitId, srvJobId);
                trackedSrvJobs.current.set(srvJobId, unit as UnitId);
              }
            }

            // Remove any tracked jobs no longer in the snapshot
            for (const [srvJobId, unitId] of trackedSrvJobs.current) {
              if (!activeSrvIds.has(srvJobId)) {
                setUnitJobDone(unitId, srvJobId);
                trackedSrvJobs.current.delete(srvJobId);
              }
            }
          }

          if (data.type === "job_completed") {
            const event = data as JobCompletedEvent;
            const { unit, repoPath, status, output, jobId } = event;
            const { cleanedOutput, meta } = parseOutputMeta(output ?? "");
            markDispatchJobCompleted(jobId, status);
            const jobMeta = jobMetaById.current.get(jobId);
            jobMetaById.current.delete(jobId);

            // Immediately refresh this project's mission state so counts
            // and the active mission list update within the SSE cycle.
            void scheduleProjectRefresh(repoPath);

            const project = useProjectStore
              .getState()
              .projects.find((p) => p.path === repoPath);
            if (project) {
              const upperUnit = unit.toUpperCase();
              const ts = Date.now();

              // RECON completion: push full report to recon-store (shown in floating panel)
              // and inject a lightweight badge into chat (no content)
              if (upperUnit === "RECON" && status === "completed") {
                const reportId = `recon-${jobId}-${ts}`;
                addReconReport({
                  id: reportId,
                  jobId,
                  repoPath,
                  projectId: project.id,
                  output: cleanedOutput,
                  ts,
                  dismissed: false,
                });

                void (async () => {
                  await scheduleProjectRefresh(repoPath);
                  const refreshedProject = useProjectStore
                    .getState()
                    .projects.find((p) => p.path === repoPath);
                  const activeMissions =
                    refreshedProject?.shadow?.activeMissions ?? [];
                  const parentFromOutput = extractParentMissionId(cleanedOutput);
                  const missionIdsFromOutput = extractMissionIds(cleanedOutput);

                  const requestBody: Record<string, unknown> = {
                    repoPath,
                    includeClaimCheck: true,
                  };

                  if (parentFromOutput !== undefined) {
                    requestBody.parentMissionId = parentFromOutput;
                  } else if (missionIdsFromOutput.length > 0) {
                    requestBody.missionIds = missionIdsFromOutput;
                  } else {
                    const parentFromEvent = deriveParentFromEventMission(
                      event.missionId ?? jobMeta?.missionId,
                      activeMissions,
                    );

                    if (parentFromEvent !== undefined) {
                      requestBody.parentMissionId = parentFromEvent;
                    } else {
                      const recentTargets = deriveRecentMissionTargets(
                        activeMissions,
                        jobMeta?.startedAt,
                      );

                      if (recentTargets?.parentMissionId !== undefined) {
                        requestBody.parentMissionId =
                          recentTargets.parentMissionId;
                      } else if (
                        recentTargets?.missionIds &&
                        recentTargets.missionIds.length > 0
                      ) {
                        requestBody.missionIds = recentTargets.missionIds;
                      } else {
                        return;
                      }
                    }
                  }

                  try {
                    const planRes = await fetch("/api/shadow/dispatch-plan", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(requestBody),
                    });

                    if (!planRes.ok) return;
                    const payload = await planRes.json();

                    if (!Array.isArray(payload?.waves)) return;
                    if (payload.waves.length === 0) return;

                    setDispatchPlan(reportId, payload);
                  } catch (error) {
                    console.warn(
                      "[JobWatcher] Failed to fetch dispatch plan after RECON completion",
                      error,
                    );
                  }
                })();

                setMessages(project.id, (prev) => {
                  const contMsg: ChatMessage = {
                    id: `continuation-${jobId}-${ts}`,
                    role: "continuation_prompt",
                    jobId,
                    unit: upperUnit,
                    repoPath,
                  };
                  return [...prev, contMsg];
                });
              } else {
                // All other units: inject job_complete data card as before
                setMessages(project.id, (prev) => [
                  ...prev,
                  {
                    id: `job-done-${jobId}-${ts}`,
                    role: "data_card" as const,
                    cardKind: "job_complete" as const,
                    unit: upperUnit,
                    sourceTool: unit.toLowerCase(),
                    payload: {
                      status,
                      output: cleanedOutput,
                      jobId,
                      handoff: meta?.handoff,
                    },
                  },
                ]);
              }
            }
          }
        } catch (err) {
          console.error("[JobWatcher] Error parsing SSE message:", err);
        }
      };

      source.onerror = () => {
        source.close();
        sourceRef.current = null;
        if (cancelled) return;
        const delay =
          BACKOFF_MS[Math.min(retryCount.current, BACKOFF_MS.length - 1)];
        retryCount.current += 1;
        retryTimer.current = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      sourceRef.current?.close();
      for (const entry of refreshTimersOnCleanup.values()) {
        if (entry.timer) {
          clearTimeout(entry.timer);
        }
        for (const resolve of entry.resolvers) resolve();
      }
      refreshTimersOnCleanup.clear();
      for (const [srvJobId, unitId] of trackedSrvJobsOnCleanup) {
        setUnitJobDone(unitId, srvJobId);
      }
      trackedSrvJobsOnCleanup.clear();
      jobMetaByIdOnCleanup.clear();
    };
  }, [
    setUnitJobActive,
    setUnitJobDone,
    setMessages,
    addReconReport,
    setDispatchPlan,
    markDispatchJobCompleted,
    refreshProjectByPath,
  ]);
}
