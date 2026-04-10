import type { TopographyPayload } from "../../../lib/shadow-types";

export function TopographyCard({ payload }: { payload: unknown }) {
  const p = payload as TopographyPayload;
  const layers: Record<string, { count: number; percentage: number }> =
    p?.topography?.layerDistribution ?? p?.layerDistribution ?? {};
  const pattern = p?.topography?.pattern ?? p?.pattern;
  const insights: string[] = p?.topography?.insights ?? p?.insights ?? [];

  const layerColor: Record<string, string> = {
    Entry: "bg-sky-400",
    Logic: "bg-accent",
    Data: "bg-orange-400",
    Utility: "bg-purple-400",
    Types: "bg-amber-400",
    Infrastructure: "bg-emerald-400",
  };

  return (
    <div className="flex flex-col gap-3">
      {pattern && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-widest text-white/25">Pattern</span>
          <span className="text-[12px] font-mono text-accent/80">{pattern}</span>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        {Object.entries(layers).map(([name, data]) => {
          const pct = data.percentage ?? 0;
          const color = layerColor[name] ?? "bg-white/30";
          return (
            <div key={name} className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-white/40 w-20 shrink-0">{name}</span>
              <div className="flex-1 h-1 bg-white/[0.05] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${color} opacity-60`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-white/30 w-8 text-right shrink-0">
                {pct.toFixed(0)}%
              </span>
              <span className="text-[10px] font-mono text-white/20 shrink-0">
                ({data.count})
              </span>
            </div>
          );
        })}
      </div>
      {insights.length > 0 && (
        <div className="text-[11px] text-white/35 leading-relaxed border-t border-white/[0.05] pt-2">
          {insights[0]}
        </div>
      )}
    </div>
  );
}
