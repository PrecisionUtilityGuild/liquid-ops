"use client";

import { FormEvent, memo, useEffect, useRef, useState } from "react";
import { X, ChevronDown } from "lucide-react";
import { ToolCallIndicator, StreamingIndicator, MessageBubble } from "./chat-ui-parts";
import type { ChatMessage } from "../../lib/chat-types";

const ChatInput = memo(function ChatInput({
  onSend,
  disabled,
  placeholder,
}: {
  onSend: (text: string) => void;
  disabled: boolean;
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!disabled) inputRef.current?.focus();
  }, [disabled]);
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
  };
  return (
    <form
      onSubmit={handleSubmit}
      className="flex gap-2 px-4 pb-4 pt-3 border-t border-white/[0.06]"
    >
      <input
        ref={inputRef}
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-lg text-[14px] text-white/80 placeholder-white/20 px-3 py-2.5 font-mono outline-none focus:border-accent/40 focus:bg-white/[0.05] transition-all disabled:opacity-40"
      />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        className="bg-accent/10 hover:bg-accent/20 text-accent text-[12px] uppercase tracking-widest px-4 py-2 rounded-lg border border-accent/20 transition-all disabled:opacity-30 disabled:cursor-not-allowed font-bold"
      >
        Send
      </button>
    </form>
  );
});

export function ChatOverlayPanel({
  isMinimized,
  setIsMinimized,
  onClose,
  messages,
  isStreaming,
  offline,
  activeUnit,
  activeProjectName,
  activeProjectCodename,
  activeMissionName,
  unitStyleText,
  unitDotColor,
  autoPilot,
  analystEnabled,
  onToggleAutoPilot,
  onToggleAnalyst,
  onClear,
  onAbort,
  activeToolCall,
  chatError,
  messagesEndRef,
  onSend,
  inputPlaceholder,
}: {
  isMinimized: boolean;
  setIsMinimized: (updater: (current: boolean) => boolean) => void;
  onClose: () => void;
  messages: ChatMessage[];
  isStreaming: boolean;
  offline: boolean;
  activeUnit: string;
  activeProjectName?: string;
  activeProjectCodename?: string;
  activeMissionName?: string;
  unitStyleText: string;
  unitDotColor: string;
  autoPilot: boolean;
  analystEnabled: boolean;
  onToggleAutoPilot: () => void;
  onToggleAnalyst: () => void;
  onClear: () => void;
  onAbort: () => void;
  activeToolCall: string | null;
  chatError: Error | null;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onSend: (text: string) => void;
  inputPlaceholder: string;
}) {
  return (
    <div
      className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-col rounded-xl overflow-hidden w-[640px] max-w-[calc(100%-2rem)]"
      style={{
        background: "rgba(9,9,11,0.95)",
        border: "1px solid rgba(255,255,255,0.07)",
        boxShadow:
          "0 12px 60px rgba(0,0,0,0.75), 0 0 0 1px rgba(139,154,107,0.05)",
        maxHeight: isMinimized ? "auto" : "min(540px, calc(100vh - 10rem))",
        backdropFilter: "blur(12px)",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${offline ? "bg-white/20" : isStreaming ? "animate-pulse" : ""}`}
            style={{ backgroundColor: offline ? undefined : unitDotColor }}
          />
          <span className={`font-bold uppercase tracking-widest text-[12px] ${unitStyleText}`}>
            {activeUnit}
          </span>
          <span className="text-white/25 text-[12px]">/</span>
          {activeProjectName && (
            <span className="text-white/60 text-[12px] tracking-wide shrink-0">
              {activeProjectName}
            </span>
          )}
          {activeProjectName &&
            activeProjectCodename &&
            activeProjectName !== activeProjectCodename && (
              <span className="text-white/30 text-[10px] font-mono uppercase tracking-wider shrink-0">
                ({activeProjectCodename})
              </span>
            )}
          {activeMissionName && (
            <>
              <span className="text-white/25 text-[12px]">/</span>
              <span className="text-accent-warm/50 text-[11px] font-mono truncate min-w-0">
                {activeMissionName}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-3">
          {messages.length > 0 && !isMinimized && (
            <button
              onClick={onClear}
              className="text-white/20 hover:text-red-400/60 text-[10px] uppercase tracking-widest font-black px-2 py-1 transition-colors mr-1"
              title="Clear chat history"
            >
              CLEAR
            </button>
          )}
          {messages.length > 0 && !isMinimized && (
            <span className="text-white/30 text-[11px] font-mono mr-1">{messages.length}</span>
          )}
          <button
            onClick={onToggleAutoPilot}
            className={`flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold px-2 py-1 rounded border transition-all ${
              autoPilot
                ? "text-accent border-accent/30 bg-accent/10"
                : "text-white/30 border-white/10 hover:text-white/50 hover:border-white/20"
            }`}
          >
            <span
              className={`w-1 h-1 rounded-full ${autoPilot ? "bg-accent animate-pulse" : "bg-white/20"}`}
            />{" "}
            AUTO
          </button>
          <button
            onClick={onToggleAnalyst}
            className={`flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold px-2 py-1 rounded border transition-all ${
              analystEnabled
                ? "text-amber-400/70 border-amber-400/25 bg-amber-400/5"
                : "text-white/30 border-white/10 hover:text-white/50 hover:border-white/20"
            }`}
          >
            <span
              className={`w-1 h-1 rounded-full ${analystEnabled ? "bg-amber-400/70" : "bg-white/20"}`}
            />{" "}
            ANLST
          </button>

          {isStreaming && (
            <button
              onClick={onAbort}
              className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold px-2 py-1 rounded border transition-all text-red-400/70 border-red-400/25 bg-red-400/5 hover:bg-red-400/15"
            >
              <span className="w-1 h-1 rounded-full bg-red-400/70 animate-pulse" /> STOP
            </button>
          )}
          <button
            onClick={() => setIsMinimized((m) => !m)}
            className="text-white/40 hover:text-white/65 transition-colors p-1.5 rounded hover:bg-white/5"
          >
            <ChevronDown
              size={12}
              className={`transition-transform duration-200 ${isMinimized ? "rotate-180" : ""}`}
            />
          </button>
          <button
            onClick={onClose}
            className="text-white/40 hover:text-white/65 transition-colors p-1.5 rounded hover:bg-white/5"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 gap-3">
                <div className="w-8 h-8 rounded-full border border-accent/20 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-accent/40" />
                </div>
                <div className="text-center">
                  <div className="text-[13px] text-accent/50 font-bold uppercase tracking-widest mb-1">
                    {activeProjectName ?? activeProjectCodename ?? "SYSTEM"} ONLINE
                  </div>
                  <div className="text-[12px] text-white/40 font-mono">Issue a directive to begin.</div>
                </div>
              </div>
            )}

            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} isStreaming={isStreaming} />
            ))}

            {isStreaming &&
              (activeToolCall ? (
                <ToolCallIndicator key={activeToolCall} toolName={activeToolCall} />
              ) : (
                <StreamingIndicator unit={activeUnit} />
              ))}

            {chatError && (
              <div className="text-[13px] font-mono text-red-400/60 bg-red-900/10 border border-red-400/10 rounded-lg px-3 py-2">
                ⚠ {chatError.message}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <ChatInput onSend={onSend} disabled={isStreaming || offline} placeholder={inputPlaceholder} />
        </>
      )}
    </div>
  );
}
