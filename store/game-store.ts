import { create } from "zustand";

export type UnitId = "OVERSEER" | "RECON" | "ENGINEER" | "ANALYST";
export type UnitStatus = "standby" | "active" | "offline";

export interface Entity {
  id: string;
  type: "MOTHERBASE" | "SATELLITE" | "UNIT";
  label: string;
  status: string;
  details?: Record<string, string | number | boolean | null | undefined>;
}

interface GameState {
  selectedEntity: Entity | null;
  selectEntity: (entity: Entity) => void;
  deselectEntity: () => void;

  // Unit activity is tracked by a set of job IDs.
  // Status is 'active' if set is not empty.
  unitJobs: Record<UnitId, Set<string>>;
  setUnitJobActive: (unit: UnitId, jobId: string) => void;
  setUnitJobDone: (unit: UnitId, jobId: string) => void;
  setAllUnitsStandby: () => void;
  setAllUnitsOffline: () => void;
}

const DEFAULT_UNIT_JOBS: Record<UnitId, Set<string>> = {
  OVERSEER: new Set(),
  RECON: new Set(),
  ENGINEER: new Set(),
  ANALYST: new Set(),
};

export const useGameStore = create<GameState>((set) => ({
  selectedEntity: null,
  selectEntity: (entity) => set({ selectedEntity: entity }),
  deselectEntity: () => set({ selectedEntity: null }),

  unitJobs: { ...DEFAULT_UNIT_JOBS },

  setUnitJobActive: (unit, jobId) =>
    set((s) => {
      const next = new Set(s.unitJobs[unit]);
      next.add(jobId);
      return { unitJobs: { ...s.unitJobs, [unit]: next } };
    }),

  setUnitJobDone: (unit, jobId) =>
    set((s) => {
      const next = new Set(s.unitJobs[unit]);
      next.delete(jobId);
      return { unitJobs: { ...s.unitJobs, [unit]: next } };
    }),

  setAllUnitsStandby: () =>
    set({
      unitJobs: {
        OVERSEER: new Set(),
        RECON: new Set(),
        ENGINEER: new Set(),
        ANALYST: new Set(),
      },
    }),

  setAllUnitsOffline: () => {
    // We handle offline status visually, but clearing jobs is the core state reset
    set({
      unitJobs: {
        OVERSEER: new Set(),
        RECON: new Set(),
        ENGINEER: new Set(),
        ANALYST: new Set(),
      },
    });
  },
}));
