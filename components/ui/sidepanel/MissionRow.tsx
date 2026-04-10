import { type MissionRowProps } from "./types";

export function MissionRow({
  mission,
  isOpen = false,
  onOpen,
}: MissionRowProps) {
  const isExecuting = mission.status === "in-progress";
  const isVerifying = mission.status === "verifying";

  const statusLabel = isExecuting ? "EXEC" : isVerifying ? "VERIFY" : "AWAIT";
  const statusColor = isExecuting
    ? "text-accent"
    : isVerifying
      ? "text-accent-warm"
      : "text-white/40";

  return (
    <button
      type="button"
      onClick={() => onOpen?.(mission)}
      className={`group border-l-2 p-2 transition-all cursor-pointer relative ${
        isExecuting
          ? "bg-accent/5 border-accent/40"
          : "bg-white/[0.01] border-white/5"
      } ${isOpen ? "ring-1 ring-accent/25" : ""} w-full text-left`}
      title={`Open mission ${mission.id}`}
    >
      <div className="flex justify-between items-center mb-1 gap-2">
        <span
          className={`text-[12px] font-black uppercase tracking-widest truncate ${isExecuting ? "text-accent" : "text-white/70"}`}
        >
          {mission.name}
        </span>
        <div className="flex gap-2 items-center shrink-0">
          <span
            className={`text-[10px] uppercase font-mono font-black ${statusColor}`}
          >
            {statusLabel}
          </span>
          <div
            className={`w-1 h-1 rounded-full ${isExecuting || isVerifying ? "bg-current animate-pulse" : "bg-white/10"} ${statusColor}`}
          />
          <span className="text-[10px] font-mono uppercase tracking-wider text-white/35">
            {isOpen ? "OPEN" : "VIEW"}
          </span>
        </div>
      </div>
      <p
        className="text-white/60 text-[11px] font-mono leading-tight line-clamp-1 italic"
        title={mission.goal}
      >
        {mission.goal}
      </p>
    </button>
  );
}
