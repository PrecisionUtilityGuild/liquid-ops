import type { MutableRefObject } from "react";
import type * as THREE from "three";
import type { RootState } from "@react-three/fiber";
import { TMP_WORLD_POS } from "./SatelliteNodeParts";

export interface SatelliteAnimationRefs {
  groupRef: MutableRefObject<THREE.Group | null>;
  detailGroupRef: MutableRefObject<THREE.Group | null>;
  radarDishRef: MutableRefObject<THREE.Group | null>;
  radarSweepRef: MutableRefObject<THREE.Mesh | null>;
  craneArmRef: MutableRefObject<THREE.Group | null>;
  blinkRefs: MutableRefObject<(THREE.Mesh | null)[]>;
  elapsedRef: MutableRefObject<number>;
  lodSampleTimerRef: MutableRefObject<number>;
  detailVisibleRef: MutableRefObject<boolean>;
  lowTierFrameToggleRef: MutableRefObject<boolean>;
}

export function updateSatelliteAnimation({
  state,
  delta,
  position,
  qualityTier,
  constructionSeed,
  refs,
}: {
  state: RootState;
  delta: number;
  position: [number, number, number];
  qualityTier: "low" | "medium" | "high";
  constructionSeed: number;
  refs: SatelliteAnimationRefs;
}) {
  if (!refs.groupRef.current) return;

  refs.elapsedRef.current += delta;
  const t = refs.elapsedRef.current;

  if (qualityTier === "low") {
    refs.lowTierFrameToggleRef.current = !refs.lowTierFrameToggleRef.current;
    if (refs.lowTierFrameToggleRef.current) return;
  }

  refs.groupRef.current.position.y =
    position[1] + Math.sin(t * 0.5 + position[0]) * 0.15;
  refs.groupRef.current.rotation.y = Math.sin(t * 0.1 + position[2]) * 0.02;

  if (refs.radarDishRef.current) {
    refs.radarDishRef.current.rotation.y = t * 0.2;
  }
  if (refs.radarSweepRef.current) {
    refs.radarSweepRef.current.rotation.y = t * 2.0;
    refs.radarSweepRef.current.scale.setScalar(1 + Math.sin(t * 4) * 0.05);
  }
  if (refs.craneArmRef.current) {
    refs.craneArmRef.current.rotation.y =
      Math.sin(t * 0.3 + constructionSeed) * 0.5;
  }

  const blinkVisible = Math.floor(t * 2) % 2 === 0;
  for (const mesh of refs.blinkRefs.current) {
    if (mesh) mesh.visible = blinkVisible;
  }

  refs.lodSampleTimerRef.current += delta;
  if (refs.lodSampleTimerRef.current >= 0.2 && refs.detailGroupRef.current) {
    refs.lodSampleTimerRef.current = 0;
    refs.groupRef.current.getWorldPosition(TMP_WORLD_POS);
    const dx = state.camera.position.x - TMP_WORLD_POS.x;
    const dz = state.camera.position.z - TMP_WORLD_POS.z;
    const distSq = dx * dx + dz * dz;
    const cutoff =
      qualityTier === "high"
        ? 240 * 240
        : qualityTier === "medium"
          ? 170 * 170
          : 120 * 120;
    const nextVisible = distSq < cutoff;
    if (nextVisible !== refs.detailVisibleRef.current) {
      refs.detailVisibleRef.current = nextVisible;
      refs.detailGroupRef.current.visible = nextVisible;
    }
  }
}
