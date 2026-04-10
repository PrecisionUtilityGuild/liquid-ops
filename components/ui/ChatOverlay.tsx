"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useChatStore } from "../../store/chat-store";
import { useSwarmStream } from "../../lib/use-swarm-stream";
import type { AgentConfig } from "../../store/project-store";
import {
  useActiveProject,
  useChatSession,
  useProjectActions,
  useSelectedEntity,
} from "@/hooks/store-selectors";
import { UNIT_STYLE, DOT_COLORS } from "./chat-ui-parts";
import type { AgentStatus } from "../../lib/chat-utils";
import { ChatOverlayPanel } from "./ChatOverlayPanel";

const EMPTY_CONFIGS: AgentConfig[] = [];

export function ChatOverlay() {
  const selectedEntity = useSelectedEntity();
  const activeProject = useActiveProject();
  const { refreshShadowStatus, setAutoPilot, updateAgentConfig } =
    useProjectActions();
  const stableConfigs = useMemo(
    () => activeProject?.agentConfigs ?? EMPTY_CONFIGS,
    [activeProject?.agentConfigs],
  );

  const autoPilot = activeProject?.autoPilot ?? false;
  const analystEnabled =
    activeProject?.agentConfigs.find((c) => c.unit === "ANALYST")?.enabled !==
    false;

  const toggleAutoPilot = useCallback(() => {
    if (!activeProject) return;
    setAutoPilot(activeProject.id, !autoPilot);
  }, [activeProject, autoPilot, setAutoPilot]);

  const toggleAnalyst = useCallback(() => {
    if (!activeProject) return;
    updateAgentConfig(activeProject.id, "ANALYST", {
      enabled: !analystEnabled,
    });
  }, [activeProject, analystEnabled, updateAgentConfig]);

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [prevId, setPrevId] = useState<string | null>(null);

  if (selectedEntity?.id !== prevId) {
    setPrevId(selectedEntity?.id ?? null);
    if (selectedEntity) {
      if (selectedEntity.type === "MOTHERBASE") {
        setIsOpen(true);
        setIsMinimized(false);
      }
    } else {
      setIsOpen(false);
    }
  }

  const [agentStatus, setAgentStatus] = useState<AgentStatus>("standby");
  useEffect(() => {
    fetch("/api/ai/orchestrate", { method: "OPTIONS" })
      .then((r) => setAgentStatus(r.ok ? "standby" : "offline"))
      .catch(() => setAgentStatus("offline"));
  }, []);

  const projectIdStr = activeProject?.id || "default";
  const chatSession = useChatSession(projectIdStr);
  const clearSession = useChatStore((s) => s.clearSession);
  const { messages, status, chatError, activeUnit, activeToolCall } =
    chatSession;
  const isStreaming = status === "streaming";

  const { send, abort } = useSwarmStream({
    projectId: projectIdStr,
    repoPath: activeProject?.path ?? "",
    agentConfigs: stableConfigs,
    autoPilot,
    onDone: refreshShadowStatus,
  });

  const handleSend = useCallback(
    (text: string) => {
      if (isStreaming || agentStatus === "offline" || !activeProject) return;
      send(text, "OVERSEER");
    },
    [isStreaming, agentStatus, activeProject, send],
  );

  const consumeSend = useChatStore((s) => s.consumeSend);
  useEffect(() => {
    if (isStreaming || agentStatus === "offline" || !activeProject) return;
    const directive = consumeSend(projectIdStr);
    if (directive) send(directive, "OVERSEER");
  }, [
    isStreaming,
    agentStatus,
    activeProject,
    projectIdStr,
    consumeSend,
    send,
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!selectedEntity || !isOpen) return null;

  const offline = agentStatus === "offline";
  const activeMission = activeProject?.shadow?.activeMissions?.[0];
  const unitStyle = UNIT_STYLE[activeUnit] ?? UNIT_STYLE.OVERSEER;
  const unitDotColor = DOT_COLORS[activeUnit] ?? "#8b9a6b";
  const activeProjectName = activeProject?.name || activeProject?.codename;
  const activeProjectCodename = activeProject?.codename;

  const inputPlaceholder = offline
    ? "Agent offline…"
    : isStreaming
      ? `${activeUnit} processing…`
      : activeProject
        ? `Directive to ${activeProjectName}…`
        : "Issue directive…";

  return (
    <ChatOverlayPanel
      isMinimized={isMinimized}
      setIsMinimized={setIsMinimized}
      onClose={() => setIsOpen(false)}
      messages={messages}
      isStreaming={isStreaming}
      offline={offline}
      activeUnit={activeUnit}
      activeProjectName={activeProjectName}
      activeProjectCodename={activeProjectCodename}
      activeMissionName={activeMission?.name}
      unitStyleText={unitStyle.text}
      unitDotColor={unitDotColor}
      autoPilot={autoPilot}
      analystEnabled={analystEnabled}
      onToggleAutoPilot={toggleAutoPilot}
      onToggleAnalyst={toggleAnalyst}
      onClear={() => clearSession(projectIdStr)}
      onAbort={abort}
      activeToolCall={activeToolCall}
      chatError={chatError}
      messagesEndRef={messagesEndRef}
      onSend={handleSend}
      inputPlaceholder={inputPlaceholder}
    />
  );
}
