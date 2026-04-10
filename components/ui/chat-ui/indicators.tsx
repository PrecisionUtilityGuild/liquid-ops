import { useEffect, useState } from "react";
import { getLabelForTool, TOOL_LABELS } from "../../../lib/chat-utils";
import type { ContinuationPromptMessage } from "../../../lib/chat-types";
import { UNIT_STYLE } from "./styles";

const SLOW_TOOLS = new Set([
  "mcp__liquid-ops__recon",
  "mcp__liquid-ops__engineer",
  "mcp__liquid-ops__analyst",
  "recon",
  "engineer",
  "analyst",
]);

const SLOW_TOOL_STYLE: Record<string, { text: string; dot: string }> = {
  recon: { text: "text-sky-400/70", dot: "bg-sky-400/70" },
  engineer: { text: "text-orange-400/70", dot: "bg-orange-400/70" },
  analyst: { text: "text-amber-400/70", dot: "bg-amber-400/70" },
};

export function UnitBadge({
  unit,
  pulse = false,
}: {
  unit: string;
  pulse?: boolean;
}) {
  const s = UNIT_STYLE[unit] ?? {
    text: "text-white/60",
    border: "border-white/20",
    dot: "bg-white/30",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 border rounded-sm px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-widest ${s.text} ${s.border}`}
    >
      <span
        className={`w-1 h-1 rounded-full ${s.dot} ${pulse ? "animate-pulse" : ""}`}
      />
      {unit}
    </span>
  );
}

export function ToolCallIndicator({ toolName }: { toolName: string }) {
  const stripped = toolName.replace(/^mcp__[a-zA-Z0-9_\-]+__/, "");
  const isSlow = SLOW_TOOLS.has(toolName) || SLOW_TOOLS.has(stripped);
  const style = SLOW_TOOL_STYLE[stripped] ?? {
    text: "text-amber-400/40",
    dot: "bg-amber-400/40",
  };
  const label =
    TOOL_LABELS[stripped] ?? TOOL_LABELS[toolName] ?? `${stripped}…`;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!isSlow) return;
    const start = Date.now();
    const iv = setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(iv);
  }, [isSlow]);

  return (
    <div
      className={`flex items-center gap-1.5 text-[12px] font-mono py-0.5 ${isSlow ? style.text : "text-amber-400/40"}`}
    >
      <div
        className={`w-1 h-1 rounded-full animate-pulse ${isSlow ? style.dot : "bg-amber-400/40"}`}
      />
      {label}
      {isSlow && elapsed > 0 && <span className="opacity-50">{elapsed}s</span>}
    </div>
  );
}

export function StreamingIndicator({ unit }: { unit: string }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <UnitBadge unit={unit} pulse />
      <div className="flex gap-1 items-center">
        {[0, 150, 300].map((delay) => (
          <div
            key={delay}
            className="w-1 h-1 rounded-full bg-white/25 animate-bounce"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

export function EngineerTicker({
  toolName,
  isStreaming,
}: {
  toolName: string;
  isStreaming: boolean;
}) {
  const label = getLabelForTool(toolName);
  return (
    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-orange-400/10">
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 bg-orange-400 ${isStreaming ? "animate-pulse" : "opacity-30"}`}
      />
      <span
        className={`text-[11px] font-mono ${isStreaming ? "text-orange-400/70" : "text-white/25"}`}
      >
        {label}
      </span>
    </div>
  );
}

export function ReconBadge({
  message,
}: {
  message: ContinuationPromptMessage;
}) {
  const repoName = message.repoPath.split("/").pop() ?? message.repoPath;
  return (
    <div className="flex items-center gap-2 py-1 pl-1">
      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
      <span className="text-[11px] font-mono text-sky-400/70">
        RECON complete — <span className="text-white/30">{repoName}</span>
      </span>
      <span className="text-[10px] font-mono text-sky-400/35 ml-1">
        ↗ report ready
      </span>
    </div>
  );
}
