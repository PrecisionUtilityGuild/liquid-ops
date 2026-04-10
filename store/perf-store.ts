import { create } from "zustand";

export type QualityTier = "high" | "medium" | "low";
export type PerfProfile = "idle" | "stress";

export interface PerfSnapshot {
  timestamp: number;
  avgFps: number;
  p95FrameTime: number;
  drawCalls: number;
  geometries: number;
  textures: number;
}

interface PerfState {
  qualityTier: QualityTier;
  lastProfile: PerfProfile;
  current: PerfSnapshot | null;
  baselines: Record<PerfProfile, PerfSnapshot | null>;
  setQualityTier: (qualityTier: QualityTier) => void;
  updateTelemetry: (snapshot: PerfSnapshot, profile: PerfProfile) => void;
}

export const usePerfStore = create<PerfState>((set) => ({
  qualityTier: "high",
  lastProfile: "idle",
  current: null,
  baselines: {
    idle: null,
    stress: null,
  },
  setQualityTier: (qualityTier) => set({ qualityTier }),
  updateTelemetry: (snapshot, profile) =>
    set((state) => ({
      current: snapshot,
      lastProfile: profile,
      baselines: {
        ...state.baselines,
        [profile]: snapshot,
      },
    })),
}));
