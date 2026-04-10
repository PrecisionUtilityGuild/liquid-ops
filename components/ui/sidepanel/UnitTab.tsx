import { useState } from "react";
import { useProjectStore } from "../../../store/project-store";
import { useGameStore, type UnitId } from "../../../store/game-store";
import { HUDBracket, HUDHeader } from "./HUDChrome";
import type {
  ProjectAgentConfig,
  UnitCalibratorProps,
  UnitTabProps,
} from "./types";

const MCP_UNITS = new Set(["RECON", "ENGINEER", "ANALYST"]);
const OVERSEER_RUNTIME_CYCLE = ["claude", "codex"] as const;
const RUNTIME_CYCLE = ["codex", "gemini", "claude"] as const;
const DEFAULT_OVERSEER_CODEX_MODEL = "gpt-5.4";

function UnitCalibrator({ activeProject }: UnitCalibratorProps) {
  const updateAgentConfig = useProjectStore((state) => state.updateAgentConfig);
  const unitJobs = useGameStore((state) => state.unitJobs);
  const [savedUnit, setSavedUnit] = useState<string | null>(null);
  const getRuntimeCycle = (unit: string) =>
    unit === "OVERSEER" ? OVERSEER_RUNTIME_CYCLE : RUNTIME_CYCLE;

  const cycleRuntime = (unit: string, current: string) => {
    const runtimeCycle = getRuntimeCycle(unit);
    const idx = (runtimeCycle as readonly string[]).indexOf(current);
    const safeIdx = idx >= 0 ? idx : 0;
    const next = runtimeCycle[(safeIdx + 1) % runtimeCycle.length];
    const existingConfig = activeProject.agentConfigs.find(
      (config) => config.unit === unit,
    );

    updateAgentConfig(activeProject.id, unit, {
      runtime: next,
      binaryPath: "",
      model:
        unit === "OVERSEER" && next === "codex"
          ? existingConfig?.model || DEFAULT_OVERSEER_CODEX_MODEL
          : existingConfig?.model,
    });
  };

  return (
    <div className="space-y-4">
      {activeProject.agentConfigs.map((config: ProjectAgentConfig) => {
        const isMcpUnit = MCP_UNITS.has(config.unit);
        const jobs = unitJobs[config.unit as UnitId] || new Set();
        const isActive = jobs.size > 0;

        return (
          <HUDBracket
            key={config.unit}
            active={isActive}
            title={isActive ? `TRANSMISSION_ACTIVE [${jobs.size}]` : undefined}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex flex-col">
                <span className="text-accent text-[12px] font-black tracking-[0.25em] uppercase">
                  {config.unit}
                </span>
                <span className="text-white/25 text-[10px] font-mono">
                  {isMcpUnit
                    ? "VIA_LIQUID-OPS-MCP"
                    : `ADDR_0x${config.unit.charCodeAt(0).toString(16)}`}
                </span>
              </div>
              <button
                onClick={() => cycleRuntime(config.unit, config.runtime)}
                className={`px-3 py-1 rounded-sm text-[11px] uppercase font-black tracking-widest transition-all ${
                  config.runtime === "claude"
                    ? "bg-accent/20 text-accent border border-accent/30 hover:bg-accent hover:text-bg-primary"
                    : config.runtime === "gemini"
                      ? "bg-cyan-500/20 text-cyan-400 border border-cyan-400/30 hover:bg-cyan-500 hover:text-black"
                      : "bg-accent-warm/20 text-accent-warm border border-accent-warm/30 hover:bg-accent-warm hover:text-bg-primary"
                }`}
              >
                {config.runtime}
              </button>
            </div>

            {!isMcpUnit && (
              <div className="flex flex-col gap-1">
                {config.unit === "OVERSEER" && config.runtime === "codex" && (
                  <div className="flex items-center gap-2 bg-black/40 border border-white/5 px-2.5 py-1.5 rounded-sm">
                    <span className="text-white/25 text-[11px] uppercase font-mono">
                      MODEL
                    </span>
                    <input
                      type="text"
                      defaultValue={config.model || DEFAULT_OVERSEER_CODEX_MODEL}
                      onBlur={(event) => {
                        updateAgentConfig(activeProject.id, config.unit, {
                          model:
                            event.target.value.trim() ||
                            DEFAULT_OVERSEER_CODEX_MODEL,
                        });
                        setSavedUnit(config.unit);
                        setTimeout(() => setSavedUnit(null), 2000);
                      }}
                      className="flex-1 bg-transparent text-[12px] text-white/60 font-mono outline-none focus:text-accent transition-all truncate selection:bg-accent selection:text-bg-primary"
                    />
                  </div>
                )}
                <div className="flex items-center gap-2 bg-black/40 border border-white/5 px-2.5 py-1.5 rounded-sm">
                  <span className="text-white/25 text-[11px] uppercase font-mono">
                    HEX_PATH
                  </span>
                  <input
                    key={`${config.unit}-${config.runtime}`}
                    type="text"
                    defaultValue={config.binaryPath || config.runtime}
                    onBlur={(event) => {
                      updateAgentConfig(activeProject.id, config.unit, {
                        binaryPath: event.target.value,
                      });
                      setSavedUnit(config.unit);
                      setTimeout(() => setSavedUnit(null), 2000);
                    }}
                    className="flex-1 bg-transparent text-[12px] text-white/60 font-mono outline-none focus:text-accent transition-all truncate selection:bg-accent selection:text-bg-primary"
                  />
                </div>
                {savedUnit === config.unit && (
                  <span className="text-[10px] font-mono text-accent/70 px-1">
                    Saved ✓
                  </span>
                )}
              </div>
            )}
          </HUDBracket>
        );
      })}
    </div>
  );
}

export function UnitTab({ activeProject }: UnitTabProps) {
  return (
    <div className="animate-in fade-in slide-in-from-right-2 duration-500 space-y-8">
      {activeProject ? (
        <div>
          <HUDHeader label="Tactical Calibration" />
          <UnitCalibrator activeProject={activeProject} />
        </div>
      ) : (
        <div className="text-[12px] text-white/30 font-mono text-center py-10 uppercase tracking-widest">
          No project selected
        </div>
      )}
    </div>
  );
}
