"use client";

import { RegisteredProject } from "@/store/project-store";

export function SetupWizardProjectCard({
  project,
  onRemove,
}: {
  project: RegisteredProject;
  onRemove: () => void;
}) {
  const isShadowActive = !!project.shadow;

  return (
    <div
      className={`flex items-center justify-between border ${isShadowActive ? "border-accent/40 bg-accent/5" : "border-white/10 bg-white/5"} rounded px-4 py-3 group hover:border-white/20 transition-colors`}
    >
      <div className="flex items-center gap-3">
        <div
          className="w-2 h-2 rounded-full relative"
          style={{ backgroundColor: project.accentColor }}
        >
          {isShadowActive && (
            <div
              className="absolute inset-0 rounded-full animate-ping opacity-75"
              style={{ backgroundColor: project.accentColor }}
            />
          )}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-white/90 text-[12px] font-medium tracking-wide">
              {project.name || project.codename}
            </span>
            <span className="text-white/40 text-[10px] font-mono uppercase tracking-wider">
              {project.codename}
            </span>
            {isShadowActive && (
              <span className="text-accent text-[8px] bg-accent/10 px-1 py-0.5 rounded border border-accent/20">
                SHADOW LINKED
              </span>
            )}
          </div>
          <p className="text-white/30 text-[9px] font-mono mt-0.5 truncate max-w-[400px]">
            {project.path}
          </p>
          {project.stats && (
            <div className="text-white/25 text-[9px] mt-0.5 flex gap-2">
              <span>
                {project.stats.files} files &middot; {project.stats.symbols}{" "}
                symbols
              </span>
              {project.shadow && (
                <span className="text-accent/60">
                  {project.shadow.activeMissions?.length ?? 0} missions active
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <button
        onClick={onRemove}
        className="text-white/20 hover:text-danger text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"
      >
        REMOVE
      </button>
    </div>
  );
}
