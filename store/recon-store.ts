import { create } from "zustand";

export type DispatchMissionStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "blocked";

export type DispatchWaveStatus = "pending" | "running" | "completed" | "failed";

export interface DispatchMissionState {
  id: number;
  name: string;
  workingSetSize: number;
  directive: string;
  status: DispatchMissionStatus;
  jobId?: string;
  conflicts?: Array<{
    filePath: string;
    byMissionId: number;
    byMissionName: string | null;
    byMissionStatus: string | null;
    byMissionBranch: string | null;
  }>;
}

export interface DispatchWaveState {
  waveIndex: number;
  status: DispatchWaveStatus;
  missions: DispatchMissionState[];
}

export interface DispatchPlanState {
  parentMissionId?: number;
  missionIds: number[];
  summary: string;
  overlapMatrix: Array<{
    missionA: number;
    missionB: number;
    sharedFiles: string[];
  }>;
  externalClaims: Array<{
    filePath: string;
    claimedByMissionId: number;
    claimedByMissionName: string | null;
    claimedByMissionStatus: string | null;
    claimedByMissionBranch: string | null;
  }>;
  waves: DispatchWaveState[];
  activeWaveIndex: number;
  launchAll: boolean;
  lastUpdated: number;
}

export interface ReconReport {
  id: string;
  jobId: string;
  repoPath: string;
  projectId: string;
  output: string;
  ts: number;
  dismissed: boolean;
  dispatchPlan?: DispatchPlanState;
}

interface DispatchPlanPayload {
  parentMissionId?: number;
  missionIds: number[];
  summary: string;
  overlapMatrix: Array<{
    missionA: number;
    missionB: number;
    sharedFiles: string[];
  }>;
  externalClaims: Array<{
    filePath: string;
    claimedByMissionId: number;
    claimedByMissionName: string | null;
    claimedByMissionStatus: string | null;
    claimedByMissionBranch: string | null;
  }>;
  waves: Array<{
    waveIndex: number;
    missions: Array<{
      id: number;
      name: string;
      workingSetSize: number;
    }>;
  }>;
}

interface WaveDispatchResult {
  missionId: number;
  jobId?: string;
  status: "dispatched" | "blocked";
  conflicts?: Array<{
    filePath: string;
    byMissionId: number;
    byMissionName: string | null;
    byMissionStatus: string | null;
    byMissionBranch: string | null;
  }>;
}

interface ReconStore {
  reports: ReconReport[];
  addReport: (report: ReconReport) => void;
  dismissReport: (id: string) => void;
  setDispatchPlan: (reportId: string, plan: DispatchPlanPayload) => void;
  clearDispatchPlan: (reportId: string) => void;
  setLaunchAll: (reportId: string, launchAll: boolean) => void;
  markWaveDispatchResults: (
    reportId: string,
    waveIndex: number,
    results: WaveDispatchResult[],
  ) => void;
  markDispatchJobCompleted: (
    jobId: string,
    status: "completed" | "failed",
  ) => void;
}

function computeWaveStatus(wave: DispatchWaveState): DispatchWaveStatus {
  if (wave.missions.length === 0) return "completed";

  if (wave.missions.every((mission) => mission.status === "completed")) {
    return "completed";
  }

  if (wave.missions.some((mission) => mission.status === "running")) {
    return "running";
  }

  if (wave.missions.some((mission) => mission.status === "pending")) {
    return "pending";
  }

  return "failed";
}

function withRecomputedPlan(plan: DispatchPlanState): DispatchPlanState {
  const waves = plan.waves.map((wave) => ({
    ...wave,
    status: computeWaveStatus(wave),
  }));

  const failedWave = waves.find((wave) => wave.status === "failed");
  const activeWave =
    failedWave ??
    waves.find((wave) => wave.status === "pending" || wave.status === "running");

  return {
    ...plan,
    waves,
    launchAll: failedWave ? false : plan.launchAll,
    activeWaveIndex: activeWave
      ? activeWave.waveIndex
      : waves[waves.length - 1]?.waveIndex ?? 1,
    lastUpdated: Date.now(),
  };
}

export const useReconStore = create<ReconStore>((set) => ({
  reports: [],

  addReport: (report) =>
    set((state) => ({
      // Keep at most 10 reports, newest first, deduplicated by jobId
      reports: [
        report,
        ...state.reports.filter((existing) => existing.jobId !== report.jobId),
      ].slice(0, 10),
    })),

  dismissReport: (id) =>
    set((state) => ({
      reports: state.reports.map((report) =>
        report.id === id ? { ...report, dismissed: true } : report,
      ),
    })),

  setDispatchPlan: (reportId, plan) =>
    set((state) => ({
      reports: state.reports.map((report) => {
        if (report.id !== reportId) return report;

        const dispatchPlan: DispatchPlanState = {
          parentMissionId: plan.parentMissionId,
          missionIds: plan.missionIds,
          summary: plan.summary,
          overlapMatrix: plan.overlapMatrix,
          externalClaims: plan.externalClaims,
          waves: plan.waves.map((wave) => ({
            waveIndex: wave.waveIndex,
            status: "pending",
            missions: wave.missions.map((mission) => ({
              ...mission,
              directive: `Mission #${mission.id}: Complete mission ${mission.id} end-to-end using /continue, run tests, and close the mission when done.`,
              status: "pending",
            })),
          })),
          activeWaveIndex: plan.waves[0]?.waveIndex ?? 1,
          launchAll: false,
          lastUpdated: Date.now(),
        };

        return {
          ...report,
          dispatchPlan,
        };
      }),
    })),

  clearDispatchPlan: (reportId) =>
    set((state) => ({
      reports: state.reports.map((report) =>
        report.id === reportId ? { ...report, dispatchPlan: undefined } : report,
      ),
    })),

  setLaunchAll: (reportId, launchAll) =>
    set((state) => ({
      reports: state.reports.map((report) => {
        if (report.id !== reportId || !report.dispatchPlan) return report;

        return {
          ...report,
          dispatchPlan: {
            ...report.dispatchPlan,
            launchAll,
            lastUpdated: Date.now(),
          },
        };
      }),
    })),

  markWaveDispatchResults: (reportId, waveIndex, results) =>
    set((state) => ({
      reports: state.reports.map((report) => {
        if (report.id !== reportId || !report.dispatchPlan) return report;

        const waves: DispatchWaveState[] = report.dispatchPlan.waves.map((wave) => {
          if (wave.waveIndex !== waveIndex) return wave;

          return {
            ...wave,
            missions: wave.missions.map((mission) => {
              const result = results.find((item) => item.missionId === mission.id);
              if (!result) return mission;

              if (result.status === "blocked") {
                return {
                  ...mission,
                  status: "blocked" as const,
                  conflicts: result.conflicts,
                };
              }

              return {
                ...mission,
                status: "running" as const,
                jobId: result.jobId,
              };
            }),
          };
        });

        return {
          ...report,
          dispatchPlan: withRecomputedPlan({
            ...report.dispatchPlan,
            waves,
            activeWaveIndex: waveIndex,
          }),
        };
      }),
    })),

  markDispatchJobCompleted: (jobId, status) =>
    set((state) => ({
      reports: state.reports.map((report) => {
        const plan = report.dispatchPlan;
        if (!plan) return report;

        let changed = false;
        const waves: DispatchWaveState[] = plan.waves.map((wave) => ({
          ...wave,
          missions: wave.missions.map((mission) => {
            if (mission.jobId !== jobId) return mission;
            changed = true;
            return {
              ...mission,
              status:
                status === "completed"
                  ? ("completed" as const)
                  : ("failed" as const),
            };
          }),
        }));

        if (!changed) return report;

        return {
          ...report,
          dispatchPlan: withRecomputedPlan({ ...plan, waves }),
        };
      }),
    })),
}));
