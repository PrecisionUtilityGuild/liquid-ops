"use client";

import { useGameStore } from "../../store/game-store";
import { AGENTS } from "../../lib/chat-utils";
import { useSelectedEntity } from "@/hooks/store-selectors";

const UNIT_COLORS: Record<
  string,
  { text: string; glow: string; border: string; dot: string }
> = {
  OVERSEER: {
    text: "text-accent",
    glow: "rgba(139,154,107,0.8)",
    border: "border-accent/40",
    dot: "bg-accent",
  },
  RECON: {
    text: "text-sky-400",
    glow: "rgba(56,189,248,0.8)",
    border: "border-sky-400/40",
    dot: "bg-sky-400",
  },
  ENGINEER: {
    text: "text-orange-400",
    glow: "rgba(251,146,60,0.8)",
    border: "border-orange-400/40",
    dot: "bg-orange-400",
  },
  ANALYST: {
    text: "text-amber-400",
    glow: "rgba(251,191,36,0.8)",
    border: "border-amber-400/40",
    dot: "bg-amber-400",
  },
};

export function FieldPersonnel() {
  const unitJobs = useGameStore((s) => s.unitJobs);
  const selectedEntity = useSelectedEntity();

  if (!selectedEntity) return null;

  return (
    <div
      className="absolute top-4 right-4 z-40 flex flex-col gap-1.5 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {AGENTS.map((agent) => {
        const jobs = unitJobs[agent.persona];
        const isActive = jobs.size > 0;
        const c = UNIT_COLORS[agent.persona];

        // Find earliest srv- job startedAt if available from job watcher
        // (srv- jobs carry no startedAt in this store, but we show the job count + tick)
        const srvJobs = [...jobs].filter((j) => j.startsWith("srv-"));
        const hasSrvActivity = srvJobs.length > 0;

        return (
          <div
            key={agent.persona}
            className={`flex items-center gap-2.5 px-3 py-2 rounded border transition-all duration-300 ${
              isActive
                ? `bg-black/70 ${c.border} backdrop-blur-sm`
                : "bg-black/40 border-white/[0.06] backdrop-blur-sm"
            }`}
            style={
              isActive
                ? {
                    boxShadow: `0 0 12px ${c.glow}22, inset 0 0 12px ${c.glow}08`,
                  }
                : undefined
            }
          >
            {/* Status dot */}
            <div className="relative shrink-0">
              <div
                className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                  isActive ? c.dot : "bg-white/15"
                }`}
                style={
                  isActive ? { boxShadow: `0 0 6px ${c.glow}` } : undefined
                }
              />
              {isActive && (
                <div
                  className={`absolute inset-0 w-1.5 h-1.5 rounded-full ${c.dot} animate-ping opacity-60`}
                />
              )}
            </div>

            {/* Name + role */}
            <div className="flex flex-col min-w-0">
              <span
                className={`text-[11px] font-black uppercase tracking-[0.18em] leading-none transition-colors duration-300 ${
                  isActive ? c.text : "text-white/35"
                }`}
              >
                {agent.callsign}
              </span>
              <span className="text-[9px] font-mono uppercase text-white/25 tracking-wider leading-none mt-0.5">
                {agent.role}
              </span>
            </div>

            {/* Status label + live indicator */}
            <div className={`ml-auto flex flex-col items-end gap-0.5 shrink-0`}>
              <span
                className={`text-[9px] font-mono uppercase tracking-widest ${isActive ? c.text : "text-white/20"}`}
              >
                {isActive
                  ? jobs.size > 1
                    ? `ACTIVE [x${jobs.size}]`
                    : "ACTIVE"
                  : "STBY"}
              </span>
              {isActive && hasSrvActivity && (
                <span className="inline-flex items-center gap-1 text-[8px] font-mono text-white/30 tabular-nums tracking-wider">
                  <span
                    className={`live-indicator-dot h-1.5 w-1.5 rounded-full ${c.dot}`}
                  />
                  LIVE
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
