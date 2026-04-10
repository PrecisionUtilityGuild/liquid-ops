"use client";
import React from "react";
import { HUDBracket, StatusRow } from "./HUDChrome";
import type { ProjectGravityHotspot, ProjectTopographyLayer, SidePanelMission, OpsTabProps } from "./types";
import { OpsTabMotherbaseView } from "./OpsTabMotherbaseView";

export function OpsTab({
  selectedEntity,
  activeProject,
  onDeselectEntity,
  isRefreshing,
  refreshPaused,
  refreshError,
  lastRefreshAt,
  canAbort,
  onRefreshMissions,
  onRefreshFull,
  onToggleRefreshPaused,
  onAbortActive,
}: OpsTabProps) {
  const [openMissionId, setOpenMissionId] = React.useState<number | null>(null);
  const [selectedHotspotPath, setSelectedHotspotPath] = React.useState<
    string | null
  >(null);
  const [jumpFeedback, setJumpFeedback] = React.useState<string | null>(null);

  const totalLayerCount = React.useMemo(() => {
    return (
      activeProject?.shadow?.topography.reduce(
        (sum, layer) => sum + layer.count,
        0,
      ) ?? 0
    );
  }, [activeProject]);

  const topographyLayers = React.useMemo<ProjectTopographyLayer[]>(() => {
    if (!activeProject?.shadow?.topography) {
      return [];
    }

    return activeProject.shadow.topography
      .filter((layer) => layer.count > 0)
      .slice()
      .sort((a, b) => b.count - a.count);
  }, [activeProject]);

  const activeMissions = React.useMemo<SidePanelMission[]>(() => {
    return activeProject?.shadow?.activeMissions ?? [];
  }, [activeProject]);

  const gravityHotspots = React.useMemo<ProjectGravityHotspot[]>(() => {
    const gravity = activeProject?.shadow?.gravity;
    if (!gravity) {
      return [];
    }

    return gravity
      .slice()
      .sort((a, b) => b.intensity - a.intensity)
      .slice(0, 5);
  }, [activeProject]);

  const openMission = React.useMemo(() => {
    if (!activeMissions.length) {
      return null;
    }
    if (openMissionId === null) {
      return activeMissions[0];
    }
    return (
      activeMissions.find((mission) => mission.id === openMissionId) ??
      activeMissions[0]
    );
  }, [activeMissions, openMissionId]);

  React.useEffect(() => {
    if (!activeMissions.length) {
      setOpenMissionId(null);
      return;
    }
    if (!activeMissions.some((mission) => mission.id === openMissionId)) {
      setOpenMissionId(activeMissions[0].id);
    }
  }, [activeMissions, openMissionId]);

  const refreshLabel = React.useMemo(() => {
    if (refreshError) {
      return `Sync error: ${refreshError}`;
    }
    if (isRefreshing) {
      return "Synchronizing live shadow state...";
    }
    if (refreshPaused) {
      return "Auto-refresh paused";
    }
    if (lastRefreshAt) {
      return `Last refresh ${new Date(lastRefreshAt).toLocaleTimeString()}`;
    }
    return "Live data ready";
  }, [isRefreshing, lastRefreshAt, refreshError, refreshPaused]);

  const handleOpenMission = React.useCallback((mission: SidePanelMission) => {
    setOpenMissionId(mission.id);
  }, []);

  const handleJumpToFile = React.useCallback(async (filePath: string) => {
    setSelectedHotspotPath(filePath);
    try {
      if (!navigator?.clipboard) {
        setJumpFeedback("Clipboard unavailable");
        return;
      }
      await navigator.clipboard.writeText(filePath);
      setJumpFeedback(`Copied ${filePath.split("/").pop()}`);
    } catch {
      setJumpFeedback("Copy failed");
    }
  }, []);

  React.useEffect(() => {
    if (!jumpFeedback) {
      return;
    }
    const timer = window.setTimeout(() => setJumpFeedback(null), 2200);
    return () => window.clearTimeout(timer);
  }, [jumpFeedback]);

  if (!selectedEntity) {
    return (
      <div className="animate-in fade-in slide-in-from-right-2 duration-500 space-y-6">
        <div className="h-64 flex flex-col items-center justify-center space-y-4 border border-white/[0.03] rounded bg-white/[0.01] relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(139,154,107,0.05)_0%,transparent_70%)]" />
          <div className="w-12 h-12 rounded-full border border-accent/20 flex items-center justify-center animate-pulse">
            <div className="w-6 h-6 rounded-full border border-accent/40 flex items-center justify-center">
              <div className="w-1 h-1 bg-accent rounded-full" />
            </div>
          </div>
          <div className="text-white/40 text-[12px] uppercase tracking-[0.3em] font-black text-center max-w-[160px]">
            Awaiting Target Selection
          </div>
        </div>
      </div>
    );
  }

  const isMotherbase = selectedEntity.type === "MOTHERBASE" && !!activeProject;
  const targetLabel = isMotherbase
    ? activeProject?.name || selectedEntity.label
    : selectedEntity.label;
  const targetSubline = isMotherbase
    ? `${activeProject?.codename ?? "MOTHERBASE"} · ${selectedEntity.status}`
    : `${selectedEntity.type} · ${selectedEntity.status}`;

  return (
    <div className="animate-in fade-in slide-in-from-right-2 duration-500 space-y-6">
      <div className="space-y-6">
        <div>
          <div className="flex justify-between items-start mb-3 gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-white/40 uppercase tracking-[0.2em] font-mono mb-1">
                Target Locked
              </div>
              <div className="text-[16px] font-black uppercase tracking-[0.25em] text-white/90 truncate">
                {targetLabel}
              </div>
              <div className="text-[11px] text-white/45 font-mono mt-0.5">
                {targetSubline}
              </div>
            </div>
            <button
              onClick={onDeselectEntity}
              className="text-[11px] text-white/40 hover:text-danger font-mono transition-colors border border-white/5 hover:border-danger/30 px-2 py-1 rounded-sm mt-1 shrink-0"
            >
              DETACH
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRefreshMissions}
              disabled={isRefreshing}
              className="text-[10px] font-black tracking-[0.2em] uppercase px-2 py-1.5 border border-accent/30 text-accent hover:bg-accent/10 disabled:opacity-40 transition-colors"
            >
              Missions
            </button>
            <button
              type="button"
              onClick={onRefreshFull}
              disabled={isRefreshing}
              className="text-[10px] font-black tracking-[0.2em] uppercase px-2 py-1.5 border border-white/10 text-white/60 hover:bg-white/5 disabled:opacity-40 transition-colors"
            >
              Full Sync
            </button>
            <button
              type="button"
              onClick={onToggleRefreshPaused}
              className="text-[10px] font-black tracking-[0.2em] uppercase px-2 py-1.5 border border-white/10 text-white/60 hover:bg-white/5 transition-colors"
            >
              {refreshPaused ? "Resume Poll" : "Pause Poll"}
            </button>
            <button
              type="button"
              onClick={onAbortActive}
              disabled={!canAbort}
              className="text-[10px] font-black tracking-[0.2em] uppercase px-2 py-1.5 border border-danger/25 text-danger/80 hover:bg-danger/10 disabled:opacity-30 transition-colors"
            >
              Abort Unit
            </button>
          </div>
          <div
            className={`mt-2 text-[10px] font-mono uppercase tracking-[0.14em] ${refreshError ? "text-danger/70" : "text-white/40"}`}
          >
            {refreshLabel}
          </div>
        </div>

        {selectedEntity.type === "MOTHERBASE" && activeProject && (
          <OpsTabMotherbaseView
            activeProject={activeProject}
            activeMissions={activeMissions}
            openMission={openMission}
            topographyLayers={topographyLayers}
            totalLayerCount={totalLayerCount}
            gravityHotspots={gravityHotspots}
            selectedHotspotPath={selectedHotspotPath}
            jumpFeedback={jumpFeedback}
            onOpenMission={handleOpenMission}
            onJumpToFile={(filePath) => void handleJumpToFile(filePath)}
          />
        )}

        {selectedEntity.type === "SATELLITE" && (
          <HUDBracket>
            <div className="space-y-1">
              <StatusRow
                label="Platform"
                value={selectedEntity.details?.Type ?? "—"}
                accent
              />
            </div>
          </HUDBracket>
        )}
      </div>
    </div>
  );
}
