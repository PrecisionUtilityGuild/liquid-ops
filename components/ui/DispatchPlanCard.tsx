"use client";

import type { DispatchPlanState } from "../../store/recon-store";

interface DispatchPlanCardProps {
  plan: DispatchPlanState;
  disabled: boolean;
  onLaunchWave: (waveIndex: number, launchAll: boolean) => void;
}

const WAVE_STATUS_CLASS: Record<
  string,
  { text: string; border: string; dot: string }
> = {
  pending: {
    text: "text-white/70",
    border: "border-white/15",
    dot: "bg-white/35",
  },
  running: {
    text: "text-sky-300",
    border: "border-sky-300/30",
    dot: "bg-sky-300",
  },
  completed: {
    text: "text-emerald-300",
    border: "border-emerald-300/30",
    dot: "bg-emerald-300",
  },
  failed: {
    text: "text-amber-300",
    border: "border-amber-300/30",
    dot: "bg-amber-300",
  },
};

const MISSION_STATUS_CLASS: Record<string, string> = {
  pending: "text-white/65 border-white/20",
  running: "text-sky-300 border-sky-300/35",
  completed: "text-emerald-300 border-emerald-300/35",
  failed: "text-amber-300 border-amber-300/35",
  blocked: "text-amber-200 border-amber-200/40",
};

export function DispatchPlanCard({
  plan,
  disabled,
  onLaunchWave,
}: DispatchPlanCardProps) {
  const activeWave =
    plan.waves.find((wave) => wave.waveIndex === plan.activeWaveIndex) ??
    plan.waves.find((wave) => wave.status === "failed") ??
    plan.waves.find(
      (wave) => wave.status === "pending" || wave.status === "running",
    ) ??
    plan.waves[0];

  const hasFailedWave = plan.waves.some((wave) => wave.status === "failed");
  const canLaunchActiveWave =
    !!activeWave && activeWave.status === "pending" && !disabled;
  const canLaunchAll =
    !hasFailedWave &&
    plan.waves.some((wave) => wave.status === "pending") &&
    !disabled;

  return (
    <div className="mt-3 rounded-lg border border-sky-400/20 bg-sky-400/[0.03]">
      <div className="px-3 py-2.5 border-b border-sky-400/15">
        <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-sky-300">
          Dispatch Plan
        </p>
        <p className="text-[11px] text-white/45 mt-1">{plan.summary}</p>
      </div>

      <div className="px-3 py-2.5 space-y-2">
        {plan.waves.map((wave) => {
          const style = WAVE_STATUS_CLASS[wave.status] ?? WAVE_STATUS_CLASS.pending;
          return (
            <div
              key={wave.waveIndex}
              className={`rounded border px-2.5 py-2 ${style.border} ${
                wave.waveIndex === activeWave?.waveIndex
                  ? "bg-white/[0.03]"
                  : "bg-black/20"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                  <span className={`text-[11px] font-bold ${style.text}`}>
                    Wave {wave.waveIndex}
                  </span>
                </div>
                <span className="text-[10px] text-white/40 uppercase tracking-wider">
                  {wave.status}
                </span>
              </div>

              <div className="mt-2 space-y-1.5">
                {wave.missions.map((mission) => {
                  const statusClass =
                    MISSION_STATUS_CLASS[mission.status] ?? MISSION_STATUS_CLASS.pending;
                  return (
                    <div
                      key={mission.id}
                      className="flex items-center justify-between text-[10px] text-white/55"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 mr-2">
                        <span className="truncate">
                          #{mission.id} {mission.name}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1 py-[1px] text-[9px] uppercase tracking-wide ${statusClass}`}
                        >
                          {mission.status}
                        </span>
                        {mission.status === "blocked" &&
                          (mission.conflicts?.length ?? 0) > 0 && (
                            <span className="shrink-0 text-[9px] text-amber-200/80">
                              {mission.conflicts?.length} conflict
                              {(mission.conflicts?.length ?? 0) === 1 ? "" : "s"}
                            </span>
                          )}
                      </div>
                      <span className="shrink-0 text-white/35">
                        {mission.workingSetSize} files
                        {mission.jobId ? ` · ${mission.jobId}` : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {(plan.overlapMatrix.length > 0 || plan.externalClaims.length > 0) && (
        <div className="px-3 py-2 border-t border-sky-400/15 text-[10px] text-amber-200/80">
          {plan.overlapMatrix.length > 0
            ? `${plan.overlapMatrix.length} overlap edges detected`
            : "No mission overlap edges"}
          {plan.externalClaims.length > 0
            ? ` · ${plan.externalClaims.length} external claim conflicts`
            : ""}
        </div>
      )}
      {hasFailedWave && (
        <div className="px-3 py-2 border-t border-amber-300/25 text-[10px] text-amber-200/85">
          Launch-all halted: resolve blocked or failed missions before continuing.
        </div>
      )}

      <div className="px-3 py-2.5 border-t border-sky-400/15 flex items-center gap-2">
        <button
          type="button"
          disabled={!activeWave || !canLaunchActiveWave}
          onClick={() =>
            activeWave && onLaunchWave(activeWave.waveIndex, false)
          }
          className="text-[10px] font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded border border-sky-300/35 text-sky-300 hover:bg-sky-300/10 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {activeWave ? `Approve Wave ${activeWave.waveIndex}` : "Approve Wave"}
        </button>
        <button
          type="button"
          disabled={!canLaunchAll}
          onClick={() => onLaunchWave(activeWave?.waveIndex ?? 1, true)}
          className="text-[10px] font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded border border-emerald-300/35 text-emerald-300 hover:bg-emerald-300/10 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {hasFailedWave
            ? "Launch All Halted"
            : plan.launchAll
              ? "Launch All Active"
              : "Launch All Waves"}
        </button>
      </div>
    </div>
  );
}
