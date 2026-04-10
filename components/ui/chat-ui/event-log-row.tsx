import { getLabelForTool } from "../../../lib/chat-utils";
import type { ChatMessage } from "../../../lib/chat-types";
import { UNIT_STYLE } from "./styles";

export function EventLogRow({ message }: { message: ChatMessage }) {
  if (message.role === "event_tool") {
    const s = UNIT_STYLE[message.unit] ?? {
      text: "text-white/40",
      dot: "bg-white/20",
    };
    return (
      <div className="flex items-center gap-2 py-0.5 pl-1">
        <span className={`w-1 h-1 rounded-full shrink-0 ${s.dot} opacity-40`} />
        <span className={`text-[11px] font-mono opacity-50 ${s.text}`}>
          {getLabelForTool(message.toolName)}
        </span>
      </div>
    );
  }

  if (message.role === "event_unit") {
    if (message.unit === "SYSTEM" && message._logFile) {
      return (
        <div className="flex items-center gap-2 py-0.5 pl-1">
          <span className="w-1 h-1 rounded-full shrink-0 bg-white/10" />
          <span
            className="text-[10px] font-mono text-white/20 truncate"
            title={message._logFile}
          >
            log → {message._logFile.replace(/.*\.liquid-ops\//, "~/.liquid-ops/")}
          </span>
        </div>
      );
    }

    const s = UNIT_STYLE[message.unit] ?? { text: "text-white/40" };
    return (
      <div className="flex items-center gap-0 w-full my-0.5">
        <div className="h-px flex-1 bg-white/[0.03]" />
        <span
          className={`text-[9px] font-bold uppercase tracking-[0.2em] px-2 ${s.text} opacity-35`}
        >
          {message.unit}
        </span>
        <div className="h-px flex-1 bg-white/[0.03]" />
      </div>
    );
  }

  return null;
}
