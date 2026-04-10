"use client";

import type { QualityTier } from "../../store/perf-store";

export function PostEffects({ qualityTier }: { qualityTier: QualityTier }) {
  void qualityTier;
  return null;
}
