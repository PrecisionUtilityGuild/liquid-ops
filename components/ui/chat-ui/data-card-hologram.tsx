import type { BriefingPayload, Hotspot } from "../../../lib/shadow-types";

export function HologramCard({ payload }: { payload: unknown }) {
  const p = payload as BriefingPayload;
  const hotspots: Hotspot[] = p?.hologram?.gravity?.hotspots ?? [];
  const pattern = p?.topography?.pattern;

  return (
    <div className="flex flex-col gap-2">
      {pattern && (
        <div className="flex items-center gap-2 pb-1">
          <span className="text-[10px] uppercase tracking-widest text-white/25">
            Architecture
          </span>
          <span className="text-[11px] font-mono text-accent/70">{pattern}</span>
        </div>
      )}
      {hotspots.slice(0, 6).map((h: Hotspot) => (
        <div
          key={h.symbol}
          className="flex items-center gap-2 py-1 border-b border-white/[0.04] last:border-0"
        >
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-mono text-white/70 truncate">{h.symbol}</div>
            <div className="text-[10px] text-white/25 truncate">
              {h.filePath?.split("/").slice(-2).join("/")}
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            <div className="flex flex-col items-center">
              <span className="text-[11px] font-mono text-sky-400/60">{h.inDegree}</span>
              <span className="text-[8px] text-white/20 uppercase">in</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[11px] font-mono text-accent/60">{h.outDegree}</span>
              <span className="text-[8px] text-white/20 uppercase">out</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[11px] font-mono text-orange-400/60">{h.gravity}</span>
              <span className="text-[8px] text-white/20 uppercase">g</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
