// ── Chat Message Discriminated Union ─────────────────────────────────────────
// Foundation for the entire chat layer.
// Every message that appears in the chat stream is represented by one of these
// variants. The `role` literal acts as the discriminant.

// ── Base ──────────────────────────────────────────────────────────────────────

interface BaseMessage {
  id: string;
}

// ── Variants ──────────────────────────────────────────────────────────────────

export interface UserMessage extends BaseMessage {
  role: "user";
  content: string;
}

export interface AssistantMessage extends BaseMessage {
  role: "assistant";
  content: string;
  unit: string; // "OVERSEER" | "RECON" | "ENGINEER" | "ANALYST"
  toolCalls?: string[];
}

export interface ContinuationPromptMessage extends BaseMessage {
  role: "continuation_prompt";
  jobId: string;
  unit: string;
  repoPath: string;
  summary?: string;
}

export interface EventToolMessage extends BaseMessage {
  role: "event_tool";
  unit: string;
  toolName: string;
}

export interface EventUnitMessage extends BaseMessage {
  role: "event_unit";
  unit: string;
  _logFile?: string;
}

// ── Tactical Data Cards ───────────────────────────────────────────────────────

export type DataCardKind =
  | "recon_briefing"
  | "recon_topography"
  | "recon_hologram"
  | "recon_scout"
  | "engineer_ticker"
  | "aar_scan"
  | "job_complete";

export interface DataCardMessage extends BaseMessage {
  role: "data_card";
  cardKind: DataCardKind;
  unit: string;
  /** Tool name that produced this card */
  sourceTool: string;
  /** Raw payload from the tool result */
  payload: unknown;
}

// ── Discriminated Union ───────────────────────────────────────────────────────

export type ChatMessage =
  | UserMessage
  | AssistantMessage
  | ContinuationPromptMessage
  | EventToolMessage
  | EventUnitMessage
  | DataCardMessage;

// ── Session ───────────────────────────────────────────────────────────────────

export interface ChatSession {
  messages: ChatMessage[];
  status: "idle" | "streaming";
  chatError: Error | null;
  activeUnit: string;
  activeToolCall: string | null;
  activeSessionId: string | null;
}
