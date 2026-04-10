import React from "react";
import { HUDBracket, HUDHeader, StatusRow } from "./HUDChrome";
import type { IntelTabProps } from "./types";

export function IntelTab({
  projects,
  selectedEntity,
  onSelectMotherbase,
}: IntelTabProps) {
  const telemetry = React.useMemo(() => {
    return projects.reduce(
      (acc, project) => {
        acc.totalFiles += project.stats?.files ?? 0;
        acc.totalSymbols += project.stats?.symbols ?? 0;
        if (project.shadow) acc.shadowActive += 1;
        acc.missionsActive += project.shadow?.activeMissions?.length ?? 0;
        return acc;
      },
      { totalFiles: 0, totalSymbols: 0, shadowActive: 0, missionsActive: 0 },
    );
  }, [projects]);

  return (
    <div className="animate-in fade-in slide-in-from-right-2 duration-500 space-y-6">
      <div>
        <HUDHeader
          label="Network Topology"
          sub={`${projects.length} node${projects.length !== 1 ? "s" : ""}`}
        />
        <div className="space-y-2">
          {projects.map((project) => {
            const isActive = selectedEntity?.id === project.id;
            return (
              <button
                key={project.id}
                onClick={() => onSelectMotherbase(project)}
                className="w-full text-left group"
              >
                <HUDBracket active={isActive}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: project.accentColor }}
                        />
                        <span className="text-[14px] font-black tracking-[0.12em] text-white/90 truncate max-w-[150px]">
                          {project.name || project.codename}
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/35 shrink-0">
                          {project.codename}
                        </span>
                      </div>
                      {project.shadow && (
                        <span className="text-[10px] text-accent/50 font-mono uppercase tracking-wider">
                          SHADOW
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-white/50 font-mono truncate">
                      {project.path}
                    </div>
                    {project.stats && (
                      <div className="flex gap-3 text-[11px] font-mono">
                        <span className="text-white/60">
                          {project.stats.files.toLocaleString()}{" "}
                          <span className="text-white/40">files</span>
                        </span>
                        <span className="text-white/60">
                          {project.stats.symbols.toLocaleString()}{" "}
                          <span className="text-white/40">symbols</span>
                        </span>
                        {project.shadow &&
                          project.shadow.activeMissions.length > 0 && (
                            <span className="text-accent/70">
                              {project.shadow.activeMissions.length}{" "}
                              <span className="text-accent/40">active</span>
                            </span>
                          )}
                      </div>
                    )}
                  </div>
                </HUDBracket>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <HUDHeader label="Fleet Telemetry" />
        <HUDBracket>
          <div className="space-y-1">
            <StatusRow label="Nodes" value={projects.length.toString()} />
            <StatusRow
              label="Total Files"
              value={telemetry.totalFiles.toLocaleString()}
              accent
            />
            <StatusRow
              label="Total Symbols"
              value={telemetry.totalSymbols.toLocaleString()}
              accent
            />
            <StatusRow
              label="Shadow Active"
              value={telemetry.shadowActive.toString()}
            />
            <StatusRow
              label="Missions Active"
              value={telemetry.missionsActive.toString()}
            />
          </div>
        </HUDBracket>
      </div>
    </div>
  );
}
