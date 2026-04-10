import type { ChatMessage } from "../../../lib/chat-types";
import { renderMarkdown } from "./markdown";
import { EngineerTicker, ReconBadge, UnitBadge } from "./indicators";
import { EventLogRow } from "./event-log-row";
import { TacticalDataCard } from "./tactical-data-card";

const BUBBLE_STYLE: Record<
  string,
  {
    bg: string;
    border: string;
    borderLeft: string;
    textClass: string;
    accentClass: string;
  }
> = {
  OVERSEER: {
    bg: "rgba(139,154,107,0.04)",
    border: "1px solid rgba(139,154,107,0.08)",
    borderLeft: "2px solid rgba(139,154,107,0.25)",
    textClass: "text-white/80",
    accentClass: "border-white/5 text-accent/30 bg-accent/30",
  },
  RECON: {
    bg: "rgba(56,189,248,0.03)",
    border: "1px solid rgba(56,189,248,0.08)",
    borderLeft: "2px solid rgba(56,189,248,0.2)",
    textClass: "text-white/65",
    accentClass: "border-sky-400/10 text-sky-400/30 bg-sky-400/30",
  },
  ENGINEER: {
    bg: "rgba(251,146,60,0.03)",
    border: "1px solid rgba(251,146,60,0.08)",
    borderLeft: "2px solid rgba(251,146,60,0.2)",
    textClass: "text-white/65",
    accentClass: "border-orange-400/10 text-orange-400/30 bg-orange-400/30",
  },
  ANALYST: {
    bg: "rgba(251,191,36,0.03)",
    border: "1px solid rgba(251,191,36,0.08)",
    borderLeft: "2px solid rgba(251,191,36,0.2)",
    textClass: "text-white/65",
    accentClass: "",
  },
};

export function MessageBubble({
  message,
  isStreaming,
}: {
  message: ChatMessage;
  isStreaming: boolean;
}) {
  if (message.role === "continuation_prompt") return <ReconBadge message={message} />;
  if (message.role === "event_tool" || message.role === "event_unit") {
    return <EventLogRow message={message} />;
  }
  if (message.role === "data_card") return <TacticalDataCard message={message} />;

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] bg-white/[0.05] border border-white/[0.08] rounded-xl px-3.5 py-2.5">
          <div className="text-[14px] font-mono text-white/70 leading-relaxed whitespace-pre-wrap">
            {message.content}
          </div>
        </div>
      </div>
    );
  }

  if (message.role !== "assistant") return null;

  const unit = message.unit ?? "OVERSEER";
  const bs = BUBBLE_STYLE[unit] ?? {
    bg: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.05)",
    borderLeft: "",
    textClass: "text-white/75",
    accentClass: "",
  };
  const toolCount = message.toolCalls?.length ?? 0;
  const opLabel = unit === "ENGINEER" ? "op" : "tool";

  return (
    <div className="flex flex-col gap-1.5">
      <UnitBadge unit={unit} />
      <div
        className="rounded-r-xl rounded-bl-xl px-4 py-3 text-[14px] leading-relaxed"
        style={{
          background: bs.bg,
          border: bs.border,
          borderLeft: bs.borderLeft || undefined,
        }}
      >
        <div className={bs.textClass}>
          {message.content ? renderMarkdown(message.content) : null}
        </div>
        {unit === "ENGINEER" &&
        isStreaming &&
        message.toolCalls &&
        message.toolCalls.length > 0 ? (
          <EngineerTicker
            toolName={message.toolCalls[message.toolCalls.length - 1]}
            isStreaming={isStreaming}
          />
        ) : (
          toolCount > 0 &&
          bs.accentClass && (
            <div
              className={`mt-2 pt-2 border-t flex items-center gap-1.5 ${bs.accentClass.split(" ")[0]}`}
            >
              <div
                className={`w-1 h-1 rounded-full ${bs.accentClass.split(" ")[2]}`}
              />
              <span
                className={`text-[11px] font-mono ${bs.accentClass.split(" ")[1]}`}
              >
                {toolCount} {opLabel}
                {toolCount !== 1 ? "s" : ""} called
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}
