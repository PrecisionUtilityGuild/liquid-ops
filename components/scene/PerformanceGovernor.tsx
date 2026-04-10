"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useProjectStore } from "../../store/project-store";
import {
  usePerfStore,
  type PerfSnapshot,
  type QualityTier,
  type PerfProfile,
} from "../../store/perf-store";

const SAMPLE_WINDOW = 180;
const SAMPLE_INTERVAL_MS = 2500;
const STRESS_PROJECT_THRESHOLD = 4;
const REQUIRED_STREAK = 3;
const QUALITY_CHANGE_COOLDOWN_MS = 8000;

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil(sorted.length * 0.95) - 1,
  );
  return sorted[index];
}

function recommendQualityTier(snapshot: PerfSnapshot): QualityTier {
  if (snapshot.p95FrameTime > 24 || snapshot.avgFps < 42) return "low";
  if (snapshot.p95FrameTime > 18.5 || snapshot.avgFps < 52) return "medium";
  return "high";
}

export function PerformanceGovernor() {
  const gl = useThree((s) => s.gl);
  const projectCount = useProjectStore((s) => s.projects.length);
  const qualityTier = usePerfStore((s) => s.qualityTier);
  const updateTelemetry = usePerfStore((s) => s.updateTelemetry);
  const setQualityTier = usePerfStore((s) => s.setQualityTier);

  const qualityRef = useRef<QualityTier>(qualityTier);
  const frameTimesRef = useRef<number[]>([]);
  const sampleTimerRef = useRef(0);
  const streakRef = useRef<Record<QualityTier, number>>({
    high: 0,
    medium: 0,
    low: 0,
  });
  const lastTierChangeRef = useRef(0);

  useEffect(() => {
    qualityRef.current = qualityTier;
  }, [qualityTier]);

  useFrame((_, delta) => {
    const frameMs = delta * 1000;
    frameTimesRef.current.push(frameMs);
    if (frameTimesRef.current.length > SAMPLE_WINDOW) {
      frameTimesRef.current.shift();
    }

    sampleTimerRef.current += frameMs;
    if (sampleTimerRef.current < SAMPLE_INTERVAL_MS) return;
    sampleTimerRef.current = 0;

    const samples = frameTimesRef.current;
    if (samples.length < 20) return;

    const avgFrameTime =
      samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const p95FrameTime = percentile95(samples);

    const snapshot: PerfSnapshot = {
      timestamp: Date.now(),
      avgFps: Number((1000 / Math.max(avgFrameTime, 0.001)).toFixed(1)),
      p95FrameTime: Number(p95FrameTime.toFixed(2)),
      drawCalls: gl.info.render.calls,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    };

    const profile: PerfProfile =
      projectCount >= STRESS_PROJECT_THRESHOLD ? "stress" : "idle";
    updateTelemetry(snapshot, profile);

    const recommendedTier = recommendQualityTier(snapshot);
    const currentTier = qualityRef.current;

    if (recommendedTier === currentTier) {
      streakRef.current = { high: 0, medium: 0, low: 0 };
      return;
    }

    const now = performance.now();
    if (now - lastTierChangeRef.current < QUALITY_CHANGE_COOLDOWN_MS) {
      return;
    }

    streakRef.current[recommendedTier] += 1;
    if (streakRef.current[recommendedTier] < REQUIRED_STREAK) {
      return;
    }

    setQualityTier(recommendedTier);
    qualityRef.current = recommendedTier;
    lastTierChangeRef.current = now;
    streakRef.current = { high: 0, medium: 0, low: 0 };
  });

  return null;
}
