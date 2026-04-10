import { UnitBadge } from "./indicators";

export function JobCompleteCard({
  payload,
  unit,
}: {
  payload: unknown;
  unit: string;
}) {
  const p = payload as {
    status: string;
    jobId?: string;
    output?: string;
    handoff?: {
      required: boolean;
      written: boolean;
      unit: string;
      missionId?: number;
      calls: number;
    };
  };
  const isSuccess = p.status === "completed";
  const statusText = isSuccess ? "SUCCESS" : "FAILED";
  const statusColor = isSuccess ? "text-emerald-400" : "text-red-400";
  const handoffState = p.handoff
    ? p.handoff.required
      ? p.handoff.written
        ? { label: "HANDOFF OK", cls: "text-emerald-400/70" }
        : { label: "HANDOFF MISSING", cls: "text-red-400/70" }
      : { label: "HANDOFF OPTIONAL", cls: "text-white/35" }
    : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UnitBadge unit={unit} />
          <span className="text-[11px] text-white/30 font-mono">#{p.jobId?.slice(-6)}</span>
        </div>
        <span className={`text-[10px] font-black tracking-widest ${statusColor}`}>
          {statusText}
        </span>
      </div>

      {handoffState && (
        <div className="flex items-center justify-between text-[10px] font-mono">
          <span className={handoffState.cls}>{handoffState.label}</span>
          {p.handoff?.missionId != null && (
            <span className="text-white/30">Mission #{p.handoff.missionId}</span>
          )}
        </div>
      )}

      {p.output && (
        <div className="mt-1">
          <div className="text-[9px] uppercase tracking-widest text-white/20 mb-1">
            Final Readout
          </div>
          <pre className="text-[11px] font-mono text-white/40 bg-black/30 rounded p-2 overflow-y-auto max-h-[120px] leading-tight">
            {p.output}
          </pre>
        </div>
      )}
    </div>
  );
}
