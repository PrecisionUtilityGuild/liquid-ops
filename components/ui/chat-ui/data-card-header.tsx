import type { DataCardKind } from "../../../lib/chat-types";

export const CARD_HEADER: Record<
  DataCardKind,
  { label: string; color: string; borderColor: string; dotColor: string }
> = {
  recon_briefing: {
    label: "TACTICAL BRIEFING",
    color: "text-sky-400",
    borderColor: "border-sky-400/20",
    dotColor: "bg-sky-400",
  },
  recon_topography: {
    label: "TOPOGRAPHY SCAN",
    color: "text-sky-400",
    borderColor: "border-sky-400/20",
    dotColor: "bg-sky-400",
  },
  recon_hologram: {
    label: "HOLOGRAM READOUT",
    color: "text-sky-400",
    borderColor: "border-sky-400/20",
    dotColor: "bg-sky-400",
  },
  recon_scout: {
    label: "ARCHITECTURE SCOUT",
    color: "text-sky-400",
    borderColor: "border-sky-400/20",
    dotColor: "bg-sky-400",
  },
  engineer_ticker: {
    label: "ENGINEER ACTIVITY",
    color: "text-orange-400",
    borderColor: "border-orange-400/20",
    dotColor: "bg-orange-400",
  },
  aar_scan: {
    label: "POST-OP SCAN",
    color: "text-amber-400",
    borderColor: "border-amber-400/20",
    dotColor: "bg-amber-400",
  },
  job_complete: {
    label: "UNIT COMPLETE",
    color: "text-emerald-400",
    borderColor: "border-emerald-400/20",
    dotColor: "bg-emerald-400",
  },
};

export function CardHeader({ kind }: { kind: DataCardKind }) {
  const h = CARD_HEADER[kind];
  return (
    <div className={`flex items-center gap-2 pb-2 mb-2 border-b ${h.borderColor}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${h.dotColor}`} />
      <span
        className={`text-[10px] font-bold uppercase tracking-[0.18em] ${h.color}`}
      >
        {h.label}
      </span>
    </div>
  );
}

export function MissionRow({
  m,
}: {
  m: { id: number; name: string; status: string; goal?: string; relevance?: number };
}) {
  const statusColor: Record<string, string> = {
    planned: "text-sky-400/60 border-sky-400/20",
    "in-progress": "text-orange-400/80 border-orange-400/30",
    completed: "text-white/20 border-white/10",
    failed: "text-red-400/60 border-red-400/20",
  };
  const sc = statusColor[m.status] ?? "text-white/30 border-white/10";

  return (
    <div className="flex items-start gap-2 py-1.5 border-b border-white/[0.04] last:border-0">
      <span className="text-[10px] font-mono text-white/25 w-6 shrink-0 pt-0.5">
        #{m.id}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[12px] text-white/70 leading-snug truncate">{m.name}</div>
        {m.goal && (
          <div className="text-[11px] text-white/30 leading-snug truncate mt-0.5">
            {m.goal}
          </div>
        )}
      </div>
      <span
        className={`text-[9px] font-bold uppercase tracking-wider border rounded px-1 py-0.5 shrink-0 ${sc}`}
      >
        {m.status}
      </span>
      {m.relevance != null && (
        <span className="text-[9px] font-mono text-sky-400/40 shrink-0 pt-0.5">
          {Math.round(m.relevance * 100)}%
        </span>
      )}
    </div>
  );
}
