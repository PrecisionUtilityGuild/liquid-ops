import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Mission } from "../lib/shadow-types";

export interface TopographyLayer {
  classification: string;
  count: number;
}

export interface GravityPoint {
  file_path: string;
  intensity: number;
}

export interface AgentConfig {
  unit: string;
  runtime: "claude" | "codex" | "gemini";
  /** Optional model override (mainly used for codex runtime). */
  model?: string;
  binaryPath?: string;
  args?: string[];
  permissionMode?: "default" | "bypassPermissions" | "plan" | "dontAsk";
  /** When false, OVERSEER is instructed not to invoke this unit. Defaults to true. */
  enabled?: boolean;
}

export interface ShadowData {
  topography: TopographyLayer[];
  gravity: GravityPoint[];
  activeMissions: Mission[]; // Added this
  lastIndexed: number | null;
  missions: {
    total: number;
    active: number;
    completed: number;
  };
}

export interface RegisteredProject {
  id: string;
  name: string;
  path: string;
  codename: string;
  accentColor: string;
  indexed: boolean;
  stats: {
    files: number;
    symbols: number;
  } | null;
  shadow: ShadowData | null;
  agentConfigs: AgentConfig[];
  addedAt: number;
  /** When true, gate events are shown as notifications but do not block execution */
  autoPilot: boolean;
}

// Codenames assigned in order of registration
const CODENAMES = [
  "ALPHA",
  "BRAVO",
  "CHARLIE",
  "DELTA",
  "ECHO",
  "FOXTROT",
  "GOLF",
  "HOTEL",
];

// Accent colors assigned per base
const ACCENT_COLORS = [
  "#b8956a",
  "#6a8b7a",
  "#8b6a6a",
  "#6a7a8b",
  "#8b9a6b",
  "#9a6a8b",
  "#6a9a9a",
  "#9a8b6a",
];

function sameTopography(a?: TopographyLayer[], b?: TopographyLayer[]) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].classification !== b[i].classification ||
      a[i].count !== b[i].count
    ) {
      return false;
    }
  }
  return true;
}

function sameGravity(a?: GravityPoint[], b?: GravityPoint[]) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].file_path !== b[i].file_path ||
      a[i].intensity !== b[i].intensity
    ) {
      return false;
    }
  }
  return true;
}

function sameActiveMissions(a?: Mission[], b?: Mission[]) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].id !== b[i].id ||
      a[i].status !== b[i].status ||
      a[i].updated_at !== b[i].updated_at
    ) {
      return false;
    }
  }
  return true;
}

function sameMissionCounts(
  a?: { total: number; active: number; completed: number },
  b?: { total: number; active: number; completed: number },
) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.total === b.total && a.active === b.active && a.completed === b.completed
  );
}

function shadowFieldChanged(
  currentShadow: ShadowData | null,
  key: keyof ShadowData,
  nextValue: ShadowData[keyof ShadowData],
) {
  if (!currentShadow) return true;
  const currentValue = currentShadow[key];

  switch (key) {
    case "topography":
      return !sameTopography(
        currentValue as TopographyLayer[] | undefined,
        nextValue as TopographyLayer[] | undefined,
      );
    case "gravity":
      return !sameGravity(
        currentValue as GravityPoint[] | undefined,
        nextValue as GravityPoint[] | undefined,
      );
    case "activeMissions":
      return !sameActiveMissions(
        currentValue as Mission[] | undefined,
        nextValue as Mission[] | undefined,
      );
    case "missions":
      return !sameMissionCounts(
        currentValue as ShadowData["missions"] | undefined,
        nextValue as ShadowData["missions"] | undefined,
      );
    default:
      return currentValue !== nextValue;
  }
}

interface ProjectState {
  projects: RegisteredProject[];
  initialized: boolean;
  addProject: (path: string, name: string) => RegisteredProject;
  removeProject: (id: string) => void;
  updateProjectStats: (
    id: string,
    stats: { files: number; symbols: number },
  ) => void;
  updateShadowData: (id: string, data: Partial<ShadowData>) => void;
  markIndexed: (id: string) => void;
  updateAgentConfig: (
    id: string,
    unit: string,
    config: Partial<AgentConfig>,
  ) => void;
  setAutoPilot: (id: string, enabled: boolean) => void;
  setInitialized: () => void;
  resetInitialized: () => void;
  refreshShadowStatus: () => Promise<void>;
  refreshMissionsOnly: () => Promise<void>;
  refreshProjectByPath: (repoPath: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: [],
      initialized: false,

      addProject: (path: string, name: string) => {
        const state = get();
        const usedCodenames = new Set(state.projects.map((p) => p.codename));
        const usedColors = new Set(state.projects.map((p) => p.accentColor));
        const codename =
          CODENAMES.find((c) => !usedCodenames.has(c)) ||
          `BASE-${state.projects.length + 1}`;
        const accentColor =
          ACCENT_COLORS.find((c) => !usedColors.has(c)) ||
          ACCENT_COLORS[state.projects.length % ACCENT_COLORS.length];
        const project: RegisteredProject = {
          id: crypto.randomUUID(),
          name,
          path,
          codename,
          accentColor,
          indexed: false,
          stats: null,
          shadow: null,
          agentConfigs: [
            {
              unit: "OVERSEER",
              runtime: "claude",
              permissionMode: "bypassPermissions",
            },
            {
              unit: "RECON",
              runtime: "codex",
              permissionMode: "bypassPermissions",
            },
            {
              unit: "ENGINEER",
              runtime: "codex",
              permissionMode: "bypassPermissions",
            },
          ],
          addedAt: Date.now(),
          autoPilot: false,
        };
        set({ projects: [...state.projects, project] });
        return project;
      },

      removeProject: (id: string) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
        }));
      },

      updateProjectStats: (
        id: string,
        stats: { files: number; symbols: number },
      ) => {
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, stats } : p,
          ),
        }));
      },

      updateShadowData: (id: string, data: Partial<ShadowData>) => {
        const project = get().projects.find((p) => p.id === id);
        if (!project) return;

        // Field-aware equality checks avoid no-op writes without JSON stringify churn.
        const isChanged = (Object.keys(data) as (keyof ShadowData)[]).some(
          (key) =>
            shadowFieldChanged(
              project.shadow,
              key,
              data[key] as ShadowData[keyof ShadowData],
            ),
        );

        if (!isChanged) return;

        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id
              ? {
                  ...p,
                  shadow: p.shadow
                    ? { ...p.shadow, ...data }
                    : ({
                        topography: [],
                        gravity: [],
                        activeMissions: [],
                        missions: { total: 0, active: 0, completed: 0 },
                        lastIndexed: null,
                        ...data,
                      } as ShadowData),
                }
              : p,
          ),
        }));
      },

      markIndexed: (id: string) => {
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, indexed: true } : p,
          ),
        }));
      },

      updateAgentConfig: (
        id: string,
        unit: string,
        config: Partial<AgentConfig>,
      ) => {
        set((state) => ({
          projects: state.projects.map((p) => {
            if (p.id !== id) return p;
            const exists = p.agentConfigs.some((ac) => ac.unit === unit);
            const agentConfigs = exists
              ? p.agentConfigs.map((ac) =>
                  ac.unit === unit ? { ...ac, ...config } : ac,
                )
              : [
                  ...p.agentConfigs,
                  { unit, runtime: "claude" as const, ...config },
                ];
            return { ...p, agentConfigs };
          }),
        }));
      },

      setAutoPilot: (id: string, enabled: boolean) => {
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, autoPilot: enabled } : p,
          ),
        }));
      },

      setInitialized: () => {
        set({ initialized: true });
      },

      resetInitialized: () => {
        set({ initialized: false });
      },

      refreshShadowStatus: async () => {
        const state = get();
        const repoPaths = state.projects.map((p) => p.path);
        if (repoPaths.length === 0) return;

        try {
          const res = await fetch("/api/shadow/project-state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repoPaths }),
          });

          if (!res.ok) return;

          const { results } = await res.json();

          set((currState) => ({
            projects: currState.projects.map((p) => {
              const ps = results[p.path];
              if (!ps) return p;

              return {
                ...p,
                indexed: true,
                stats: { files: ps.stats.files, symbols: ps.stats.symbols },
                shadow: {
                  topography: ps.topography,
                  gravity: ps.gravity,
                  activeMissions: ps.activeMissions,
                  missions: ps.stats.missions,
                  lastIndexed: ps.stats.lastIndexed,
                } as ShadowData,
              };
            }),
          }));
        } catch (error) {
          console.error("Failed to refresh shadow status", error);
        }
      },

      refreshMissionsOnly: async () => {
        const state = get();
        const indexedProjects = state.projects.filter((p) => p.indexed);
        if (indexedProjects.length === 0) return;

        const repoPaths = indexedProjects.map((p) => p.path);

        try {
          const res = await fetch("/api/shadow/project-state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repoPaths }),
          });

          if (!res.ok) return;

          const { results } = await res.json();

          for (const p of indexedProjects) {
            const ps = results[p.path];
            if (!ps) continue;
            get().updateShadowData(p.id, {
              activeMissions: ps.activeMissions,
              missions: ps.stats.missions,
            });
          }
        } catch (error) {
          console.error("Failed to refresh missions", error);
        }
      },

      refreshProjectByPath: async (repoPath: string) => {
        const project = get().projects.find((p) => p.path === repoPath);
        if (!project?.indexed) return;

        try {
          const res = await fetch("/api/shadow/project-state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repoPath }),
          });

          if (!res.ok) return;

          const { results } = await res.json();
          const ps = results[repoPath];
          if (!ps) return;

          get().updateShadowData(project.id, {
            activeMissions: ps.activeMissions,
            missions: ps.stats.missions,
          });
        } catch (error) {
          console.error(`Failed to refresh project ${repoPath}`, error);
        }
      },
    }),
    {
      name: "liquid-ops-projects",
      version: 4,
      migrate: (persisted: unknown, version: number) => {
        const state = persisted as { projects?: RegisteredProject[] };
        if (version < 4) {
          // Add autoPilot default false to all projects
          if (state.projects) {
            state.projects = state.projects.map((p) => ({
              ...p,
              autoPilot: p.autoPilot ?? false,
            }));
          }
        }
        if (version < 2) {
          // Fix permissionMode: 'plan' → 'bypassPermissions' for all units
          if (state.projects) {
            state.projects = state.projects.map((p) => ({
              ...p,
              agentConfigs: (p.agentConfigs ?? []).map((ac) => ({
                ...ac,
                permissionMode:
                  ac.permissionMode === "plan"
                    ? "bypassPermissions"
                    : (ac.permissionMode ?? "bypassPermissions"),
              })),
            }));
          }
        }
        if (version < 3) {
          // Remove OVERWATCH unit; ensure RECON/ENGINEER exist with correct defaults
          if (state.projects) {
            state.projects = state.projects.map((p) => {
              const filtered = (p.agentConfigs ?? []).filter(
                (ac) => ac.unit !== "OVERWATCH",
              );
              const has = (u: string) => filtered.some((ac) => ac.unit === u);
              if (!has("RECON"))
                filtered.push({
                  unit: "RECON",
                  runtime: "codex",
                  permissionMode: "bypassPermissions",
                } as AgentConfig);
              if (!has("ENGINEER"))
                filtered.push({
                  unit: "ENGINEER",
                  runtime: "codex",
                  permissionMode: "bypassPermissions",
                } as AgentConfig);
              return { ...p, agentConfigs: filtered };
            });
          }
        }
        return state;
      },
    },
  ),
);
