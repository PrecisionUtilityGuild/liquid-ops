"use client";
import React from "react";
import { HUDBracket, HUDHeader, StatusRow } from "./HUDChrome";
import { MissionRow } from "./MissionRow";
import type { ProjectGravityHotspot, ProjectTopographyLayer, SidePanelMission, OpsTabProps } from "./types";
export function OpsTabMotherbaseView({
  activeProject, activeMissions, openMission, topographyLayers, totalLayerCount,
  gravityHotspots, selectedHotspotPath, jumpFeedback, onOpenMission, onJumpToFile,
}: {
  activeProject: NonNullable<OpsTabProps["activeProject"]>; activeMissions: SidePanelMission[];
  openMission: SidePanelMission | null; topographyLayers: ProjectTopographyLayer[]; totalLayerCount: number;
  gravityHotspots: ProjectGravityHotspot[]; selectedHotspotPath: string | null; jumpFeedback: string | null;
  onOpenMission: (mission: SidePanelMission) => void; onJumpToFile: (filePath: string) => void;
}) {
  return (
    <>
      <HUDBracket>
        <div className="space-y-1">
          <StatusRow
            label="Path"
            value={activeProject.path.split("/").slice(-2).join("/")}
          />
          <StatusRow
            label="Files"
            value={activeProject.stats?.files?.toLocaleString() ?? "—"}
            accent
          />
          <StatusRow
            label="Symbols"
            value={activeProject.stats?.symbols?.toLocaleString() ?? "—"}
            accent
          />
          {activeProject.shadow && (
            <>
              <StatusRow
                label="Missions Total"
                value={activeProject.shadow.missions.total.toString()}
              />
              <StatusRow
                label="Active"
                value={activeMissions.length.toString()}
                accent={activeMissions.length > 0}
              />
              <StatusRow
                label="Completed"
                value={activeProject.shadow.missions.completed.toString()}
              />
            </>
          )}
        </div>
      </HUDBracket>

      <div>
        <HUDHeader label="Active Missions" sub={activeMissions.length.toString()} />
        {activeMissions.length === 0 && (
          <div className="text-[11px] font-mono text-white/35 uppercase tracking-wider px-1 py-1">
            No live missions
          </div>
        )}
        {activeMissions.length > 0 && (
          <div className="space-y-2">
            {activeMissions.map((mission) => (
              <MissionRow
                key={mission.id}
                mission={mission}
                isOpen={openMission?.id === mission.id}
                onOpen={onOpenMission}
              />
            ))}
          </div>
        )}
        {openMission && (
          <div className="mt-2 border border-accent/20 bg-accent/5 px-2.5 py-2 rounded-sm">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-accent uppercase tracking-[0.2em] font-black">
                Mission #{openMission.id}
              </span>
              <span className="text-[10px] text-white/45 uppercase tracking-[0.12em] font-mono">
                {openMission.status}
              </span>
            </div>
            <p className="text-[11px] text-white/65 font-mono mt-1 leading-tight">
              {openMission.goal}
            </p>
          </div>
        )}
      </div>

      {topographyLayers.length > 0 && (
        <div>
          <HUDHeader label="Architecture" />
          <div className="space-y-1.5">
            {topographyLayers.map((layer: ProjectTopographyLayer) => {
              const pct =
                totalLayerCount > 0
                  ? Math.round((layer.count / totalLayerCount) * 100)
                  : 0;
              return (
                <div key={layer.classification} className="flex items-center gap-2">
                  <span className="text-[11px] text-white/50 uppercase font-mono w-20 shrink-0">
                    {layer.classification}
                  </span>
                  <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent/40 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-white/60 font-mono w-6 text-right shrink-0">
                    {layer.count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <HUDHeader label="Gravity Hotspots" />
        {gravityHotspots.length === 0 && (
          <div className="text-[11px] font-mono text-white/35 uppercase tracking-wider px-1 py-1">
            No hotspot data
          </div>
        )}
        {gravityHotspots.length > 0 && (
          <div className="space-y-2">
            {gravityHotspots.map((hotspot, index) => {
              const isSelected = selectedHotspotPath === hotspot.file_path;
              return (
                <div
                  key={`${hotspot.file_path}-${index}`}
                  className={`flex flex-col gap-1 px-2.5 py-2 bg-black/30 border-l rounded-r-sm ${
                    isSelected ? "border-accent/50" : "border-accent/20"
                  }`}
                >
                  <div className="flex justify-between items-center overflow-hidden gap-3">
                    <span className="text-[12px] text-white/70 font-mono truncate">
                      {hotspot.file_path.split("/").pop()}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-accent font-mono">
                        {hotspot.intensity}λ
                      </span>
                      <button
                        type="button"
                        onClick={() => onJumpToFile(hotspot.file_path)}
                        className="text-[10px] font-black uppercase tracking-[0.15em] border border-white/10 px-1.5 py-0.5 text-white/55 hover:text-accent hover:border-accent/30"
                        title="Copy full file path"
                      >
                        Jump
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-[2px] bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent/35"
                      style={{
                        width: `${gravityHotspots.length ? Math.round((hotspot.intensity / gravityHotspots[0].intensity) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  {isSelected && (
                    <div className="text-[10px] font-mono text-white/45 truncate">
                      {hotspot.file_path}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      {jumpFeedback && (
        <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-accent/70 mt-2">
          {jumpFeedback}
        </div>
      )}
      </div>
    </>
  );
}
