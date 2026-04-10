"use client";
import React from "react";
import dynamic from "next/dynamic";
import { useChatStore } from "../../../store/chat-store";
import type { SidePanelEntity, SidePanelTab } from "./types";
import {
  useActiveProject,
  useActiveProjectId,
  useAnyUnitActive,
  useChatSession,
  useGameActions,
  useProjectActions,
  useProjects,
  useSelectedEntity,
} from "@/hooks/store-selectors";

const IntelTab = dynamic(
  () => import("./IntelTab").then((mod) => mod.IntelTab),
  {
    ssr: false,
    loading: () => (
      <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/35">
        Loading Intel...
      </div>
    ),
  },
);
const OpsTab = dynamic(() => import("./OpsTab").then((mod) => mod.OpsTab), {
  ssr: false,
  loading: () => (
    <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/35">
      Loading Ops...
    </div>
  ),
});
const UnitTab = dynamic(() => import("./UnitTab").then((mod) => mod.UnitTab), {
  ssr: false,
  loading: () => (
    <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/35">
      Loading Unit...
    </div>
  ),
});

const TABS: SidePanelTab[] = ["INTEL", "OPS", "UNIT"];

export function SidePanel() {
  const selectedEntity = useSelectedEntity() as SidePanelEntity | null;
  const { selectEntity, deselectEntity, setAllUnitsStandby } = useGameActions();
  const projects = useProjects();
  const { refreshShadowStatus, refreshMissionsOnly } = useProjectActions();
  const setChatSession = useChatStore((state) => state.setSession);
  const [activeTab, setActiveTab] = React.useState<SidePanelTab>("INTEL");
  const [isOpsRefreshing, setIsOpsRefreshing] = React.useState(false);
  const [opsRefreshError, setOpsRefreshError] = React.useState<string | null>(
    null,
  );
  const [opsRefreshErrorAt, setOpsRefreshErrorAt] = React.useState<
    number | null
  >(null);
  const [opsLastRefreshAt, setOpsLastRefreshAt] = React.useState<number | null>(
    null,
  );
  const [opsRefreshPaused, setOpsRefreshPaused] = React.useState(false);
  const anyUnitActive = useAnyUnitActive();

  const activeProject = useActiveProject();
  const activeProjectId = useActiveProjectId() ?? "default";
  const activeChatSession = useChatSession(activeProjectId);
  const canAbortActiveSession =
    activeChatSession.status === "streaming" &&
    !!activeChatSession.activeSessionId;

  const runOpsRefresh = React.useCallback(
    async (mode: "missions" | "full") => {
      setIsOpsRefreshing(true);
      setOpsRefreshError(null);
      setOpsRefreshErrorAt(null);
      try {
        if (mode === "full") {
          await refreshShadowStatus();
        } else {
          await refreshMissionsOnly();
        }
        setOpsLastRefreshAt(Date.now());
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unable to refresh shadow data";
        setOpsRefreshError(message);
        setOpsRefreshErrorAt(Date.now());
      } finally {
        setIsOpsRefreshing(false);
      }
    },
    [refreshMissionsOnly, refreshShadowStatus],
  );

  React.useEffect(() => {
    if (opsRefreshErrorAt === null) {
      return;
    }

    const timer = window.setTimeout(() => {
      setOpsRefreshError(null);
      setOpsRefreshErrorAt(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [opsRefreshErrorAt]);

  const abortActiveSession = React.useCallback(async () => {
    const sessionId = activeChatSession.activeSessionId;
    if (!sessionId) {
      return;
    }

    try {
      await fetch("/api/ai/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
    } finally {
      setChatSession(activeProjectId, {
        status: "idle",
        activeToolCall: null,
        activeSessionId: null,
      });
      setAllUnitsStandby();
    }
  }, [
    activeChatSession.activeSessionId,
    activeProjectId,
    setAllUnitsStandby,
    setChatSession,
  ]);

  React.useEffect(() => {
    if (activeTab !== "OPS" || opsRefreshPaused || !activeProject?.id) {
      return;
    }

    // Initial fetch on tab entry
    void runOpsRefresh("missions");
  }, [activeProject?.id, activeTab, opsRefreshPaused, runOpsRefresh]);

  return (
    <aside className="relative flex w-[320px] shrink-0 flex-col bg-bg-primary border-l border-white/[0.05] h-screen overflow-hidden select-none">
      <div className="absolute inset-0 pointer-events-none z-50 opacity-[0.02] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
      <div className="absolute inset-0 pointer-events-none z-50 opacity-[0.03] bg-gradient-to-b from-accent/5 via-transparent to-accent/5 animate-pulse" />
      <div className="px-6 pt-8 pb-6 border-b border-white/[0.05] bg-gradient-to-b from-white/[0.03] to-transparent relative">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <h2 className="text-white text-[15px] font-black uppercase tracking-[0.5em] leading-none">
              MOTHERBASE
            </h2>
            <div
              className={`mt-1 text-[10px] font-mono uppercase tracking-[0.3em] transition-colors duration-500 ${anyUnitActive ? "text-accent animate-pulse" : "text-accent/60"}`}
            >
              {anyUnitActive
                ? "COMM_LINK_ACTIVE // STREAMING"
                : "Central Terminal // Ops_v1.0"}
            </div>
          </div>
          <div className="flex gap-1.5 items-center">
            <div
              className={`flex flex-col gap-0.5 ${anyUnitActive ? "animate-[bounce_2s_infinite]" : ""}`}
            >
              <div
                className={`w-4 h-[1px] transition-colors ${anyUnitActive ? "bg-accent shadow-[0_0_8px_rgba(139,154,107,0.8)]" : "bg-accent/40"}`}
              />
              <div
                className={`w-6 h-[1px] transition-colors ${anyUnitActive ? "bg-accent shadow-[0_0_8px_rgba(139,154,107,1)]" : "bg-accent"}`}
              />
              <div
                className={`w-4 h-[1px] transition-colors ${anyUnitActive ? "bg-accent shadow-[0_0_8px_rgba(139,154,107,0.8)]" : "bg-accent/40"}`}
              />
            </div>
          </div>
        </div>

        <nav className="flex mt-8 gap-6 relative">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`text-[13px] font-black tracking-[0.3em] pb-3 relative transition-all duration-300 ${activeTab === tab ? "text-accent" : "text-white/40 hover:text-white/60"}`}
            >
              {tab}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 w-full h-[3px] bg-accent shadow-[0_0_10px_rgba(139,154,107,0.8)]" />
              )}
            </button>
          ))}
          <div className="absolute bottom-0 left-0 w-full h-[1px] bg-white/[0.05]" />
        </nav>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8 scrollbar-hide relative z-20">
        {activeTab === "INTEL" && (
          <IntelTab
            projects={projects}
            selectedEntity={selectedEntity}
            onSelectMotherbase={(project) =>
              selectEntity({
                id: project.id,
                type: "MOTHERBASE",
                label: project.name || project.codename,
                status: "operational",
                details: {
                  projectId: project.id,
                  path: project.path,
                  projectName: project.name,
                  codename: project.codename,
                },
              })
            }
          />
        )}
        {activeTab === "OPS" && (
          <OpsTab
            selectedEntity={selectedEntity}
            activeProject={activeProject}
            onDeselectEntity={deselectEntity}
            isRefreshing={isOpsRefreshing}
            refreshPaused={opsRefreshPaused}
            refreshError={opsRefreshError}
            lastRefreshAt={opsLastRefreshAt}
            canAbort={canAbortActiveSession}
            onRefreshMissions={() => runOpsRefresh("missions")}
            onRefreshFull={() => runOpsRefresh("full")}
            onToggleRefreshPaused={() =>
              setOpsRefreshPaused((paused) => !paused)
            }
            onAbortActive={abortActiveSession}
          />
        )}
        {activeTab === "UNIT" && <UnitTab activeProject={activeProject} />}
      </div>
    </aside>
  );
}
