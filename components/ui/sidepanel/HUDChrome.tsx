import React from "react";

export function HUDHeader({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="mb-4 relative group">
      <div className="flex items-baseline gap-2">
        <div className="w-1 h-3 bg-accent shadow-[0_0_8px_rgba(139,154,107,0.4)]" />
        <h3 className="text-accent text-[13px] font-bold uppercase tracking-[0.2em]">
          {label}
        </h3>
        {sub && (
          <span className="text-white/40 text-[11px] font-mono tracking-tighter">
            [{sub}]
          </span>
        )}
      </div>
      <div className="absolute -bottom-1 left-0 w-full h-[1px] bg-gradient-to-r from-accent/30 to-transparent scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-500" />
      <div className="absolute -bottom-1 left-0 w-full h-[1px] bg-white/5" />
    </div>
  );
}

export function HUDBracket({
  children,
  title,
  active,
}: {
  children: React.ReactNode;
  title?: string;
  active?: boolean;
}) {
  return (
    <div
      className={`relative p-3 border-l-2 transition-all duration-300 ${
        active
          ? "border-accent bg-accent/5 shadow-[inset_4px_0_12px_rgba(139,154,107,0.05)]"
          : "border-white/10 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/20"
      }`}
    >
      <div className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-white/20 group-hover:border-accent/40" />
      <div className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l border-white/20 group-hover:border-accent/40" />

      {title && (
        <div className="flex justify-between items-center mb-2">
          <div className="text-[11px] text-white/50 uppercase tracking-[0.2em] font-mono">
            {title}
          </div>
          {active && (
            <div className="w-1 h-1 rounded-full bg-accent animate-pulse" />
          )}
        </div>
      )}
      {children}
    </div>
  );
}

export function StatusRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex justify-between text-[13px] font-mono py-1 group">
      <span className="text-white/50 uppercase tracking-tighter group-hover:text-white/65 transition-colors">
        {label}
      </span>
      <span
        className={`tracking-tight ${accent ? "text-accent font-bold" : "text-white/70"}`}
      >
        {value}
      </span>
    </div>
  );
}
