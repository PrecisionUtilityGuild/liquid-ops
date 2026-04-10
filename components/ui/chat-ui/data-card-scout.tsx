import type { ScoutPayload } from "../../../lib/shadow-types";

export function ScoutCard({ payload }: { payload: unknown }) {
  const p = payload as ScoutPayload;
  const violations = p?.violations ?? p?.patternViolations ?? [];
  const anomalies = p?.anomalies ?? p?.gravityAnomalies ?? [];
  const drifts = p?.drifts ?? p?.architecturalDrifts ?? [];

  const sevColor: Record<string, string> = {
    high: "text-red-400/70",
    medium: "text-amber-400/60",
    low: "text-white/35",
  };

  return (
    <div className="flex flex-col gap-3">
      {violations.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Pattern Violations
          </div>
          {violations.slice(0, 4).map((v, i: number) => (
            <div
              key={i}
              className="flex items-start gap-2 py-1 border-b border-white/[0.04] last:border-0"
            >
              <span
                className={`text-[10px] font-bold shrink-0 ${sevColor[v.severity] ?? "text-white/40"}`}
              >
                [{v.severity}]
              </span>
              <span className="text-[11px] text-white/50 leading-snug">
                {v.message ?? v.description}
              </span>
            </div>
          ))}
        </div>
      )}

      {anomalies.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Gravity Anomalies
          </div>
          {anomalies.slice(0, 3).map((a, i: number) => (
            <div key={i} className="text-[11px] text-white/45 py-0.5 truncate">
              {a.symbol ?? a.description}
            </div>
          ))}
        </div>
      )}

      {drifts.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Architectural Drift
          </div>
          {drifts.slice(0, 3).map((d, i: number) => (
            <div key={i} className="text-[11px] text-white/45 py-0.5 leading-snug">
              {d.message ?? d.description}
            </div>
          ))}
        </div>
      )}

      {violations.length === 0 && anomalies.length === 0 && drifts.length === 0 && (
        <div className="text-[12px] text-white/30 py-1">No anomalies detected.</div>
      )}
    </div>
  );
}
