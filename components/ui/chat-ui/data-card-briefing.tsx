import type { BriefingPayload, Mission, Hotspot } from "../../../lib/shadow-types";
import { MissionRow } from "./data-card-header";

export function BriefingCard({ payload }: { payload: unknown }) {
  const p = payload as BriefingPayload;
  const candidates: Mission[] =
    p?.briefing?.next_work_candidates ?? p?.next_work_candidates ?? [];
  const counts = p?.briefing?.counts ?? p?.counts;
  const hologram = p?.hologram;

  return (
    <div className="flex flex-col gap-3">
      {counts && (
        <div className="flex gap-3">
          {[
            { label: "Total", val: counts.total, color: "text-white/50" },
            {
              label: "Active",
              val: counts.active ?? counts["in-progress"],
              color: "text-orange-400/70",
            },
            { label: "Done", val: counts.completed, color: "text-sky-400/70" },
          ].map(
            ({ label, val, color }) =>
              val != null && (
                <div key={label} className="flex flex-col items-center gap-0.5">
                  <span className={`text-[18px] font-mono font-bold leading-none ${color}`}>
                    {val}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-white/25">
                    {label}
                  </span>
                </div>
              ),
          )}
        </div>
      )}

      {candidates.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Next Work Candidates
          </div>
          {candidates.slice(0, 5).map((m: Mission) => (
            <MissionRow key={m.id} m={m} />
          ))}
        </div>
      )}

      {hologram?.gravity?.hotspots && hologram.gravity.hotspots.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Gravity Hotspots
          </div>
          {hologram.gravity.hotspots.slice(0, 4).map((h: Hotspot) => (
            <div
              key={h.symbol}
              className="flex items-center gap-2 py-1 border-b border-white/[0.04] last:border-0"
            >
              <span className="text-[12px] font-mono text-accent/80 truncate flex-1">
                {h.symbol}
              </span>
              <span className="text-[10px] font-mono text-white/25 shrink-0">
                ↑{h.inDegree} ↓{h.outDegree}
              </span>
              <span className="text-[10px] font-mono text-sky-400/50 shrink-0">
                g{h.gravity}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
