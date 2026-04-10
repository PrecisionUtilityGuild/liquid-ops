import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ChatMessage, ChatSession } from "../lib/chat-types";

// ── Default ───────────────────────────────────────────────────────────────────

const DEFAULT_SESSION: ChatSession = {
  messages: [],
  status: "idle",
  chatError: null,
  activeUnit: "OVERSEER",
  activeToolCall: null,
  activeSessionId: null,
};

// ── Store Interface ───────────────────────────────────────────────────────────

interface ChatStore {
  sessions: Record<string, ChatSession>;
  /** Pending directives to be sent via the swarm stream, keyed by projectId */
  pendingSends: Record<string, string>;
  getSession: (projectId: string) => ChatSession;
  setSession: (
    projectId: string,
    update:
      | Partial<ChatSession>
      | ((prev: ChatSession) => Partial<ChatSession>),
  ) => void;
  setMessages: (
    projectId: string,
    update: (prev: ChatMessage[]) => ChatMessage[],
  ) => void;
  clearSession: (projectId: string) => void;
  enqueueSend: (projectId: string, directive: string) => void;
  consumeSend: (projectId: string) => string | undefined;
}

// ── Store ─────────────────────────────────────────────────────────────────────

export const useChatStore = create<ChatStore>()(
  persist(
    (set, get) => ({
      sessions: {},
      pendingSends: {},

      getSession: (projectId) => get().sessions[projectId] ?? DEFAULT_SESSION,

      setSession: (projectId, update) =>
        set((state) => {
          const current = state.sessions[projectId] ?? DEFAULT_SESSION;
          const resolved =
            typeof update === "function" ? update(current) : update;
          return {
            sessions: {
              ...state.sessions,
              [projectId]: { ...current, ...resolved },
            },
          };
        }),

      setMessages: (projectId, update) =>
        set((state) => {
          const current = state.sessions[projectId] ?? DEFAULT_SESSION;
          return {
            sessions: {
              ...state.sessions,
              [projectId]: { ...current, messages: update(current.messages) },
            },
          };
        }),

      clearSession: (projectId) =>
        set((state) => ({
          sessions: {
            ...state.sessions,
            [projectId]: { ...DEFAULT_SESSION },
          },
        })),

      enqueueSend: (projectId, directive) =>
        set((state) => ({
          pendingSends: { ...state.pendingSends, [projectId]: directive },
        })),

      consumeSend: (projectId) => {
        const directive = get().pendingSends[projectId];
        if (!directive) return undefined;
        set((state) => {
          const next = { ...state.pendingSends };
          delete next[projectId];
          return { pendingSends: next };
        });
        return directive;
      },
    }),
    {
      name: "liquid-ops-chat-v1",
      storage: createJSONStorage(() => localStorage),
      // Only persist messages + activeUnit. Streaming-state is ephemeral.
      partialize: (state) => ({
        sessions: Object.fromEntries(
          Object.entries(state.sessions).map(([id, session]) => [
            id,
            {
              messages: session.messages,
              activeUnit: session.activeUnit,
              // Reset ephemeral fields on restore
              status: "idle" as const,
              chatError: null,
              activeToolCall: null,
              activeSessionId: null,
            },
          ]),
        ),
      }),
    },
  ),
);
