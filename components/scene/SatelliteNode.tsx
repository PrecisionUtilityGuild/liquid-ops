"use client";

import { useRef, useMemo } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGameStore } from "../../store/game-store";
import { usePerfStore } from "../../store/perf-store";
import { SeededRandom } from "./utils";
import { PooledBox as Box, PooledCylinder as Cylinder } from "./SharedPools";
import { type PlatformType } from "../../lib/scene-types";
import {
  RadarDish,
  Beacon,
  CraneSmall,
  StorageStack,
  PlatformDeck,
  SatelliteLabel,
  SATELLITE_PALETTE,
} from "./SatelliteNodeParts";
import { updateSatelliteAnimation } from "./SatelliteNodeAnimation";
import { SATELLITE_OFFSETS } from "./SatelliteNodeLayout";

export { SATELLITE_OFFSETS };

export interface SatelliteNodeProps {
  position: [number, number, number];
  label: string;
  color?: string;
  accentColor?: string;
  platformType: PlatformType;
  baseId: string;
  baseLabel: string;
}

export function SatelliteNode({
  position,
  label,
  accentColor = "#8b9a6b",
  platformType,
  baseId,
  baseLabel,
}: SatelliteNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const detailGroupRef = useRef<THREE.Group>(null);
  const radarDishRef = useRef<THREE.Group>(null);
  const radarSweepRef = useRef<THREE.Mesh>(null);
  const craneArmRef = useRef<THREE.Group>(null);
  const blinkRefs = useRef<(THREE.Mesh | null)[]>([]);
  const elapsedRef = useRef(0);
  const lodSampleTimerRef = useRef(0);
  const detailVisibleRef = useRef(true);
  const lowTierFrameToggleRef = useRef(false);
  const entityId = `${baseId}:${label}`;
  const isSelected = useGameStore((s) => s.selectedEntity?.id === entityId);
  const qualityTier = usePerfStore((s) => s.qualityTier);
  const selectEntity = useGameStore((s) => s.selectEntity);
  const deselectEntity = useGameStore((s) => s.deselectEntity);

  const config = useMemo(() => {
    const rng = new SeededRandom(entityId);
    return {
      radarSeed: rng.next(),
      storageSeed1: rng.next(),
      constructionSeed: rng.next(),
      storageSeed2: rng.next(),
      storageSeed3: rng.next(),
    };
  }, [entityId]);

  useFrame((state, delta) => {
    updateSatelliteAnimation({
      state,
      delta,
      position,
      qualityTier,
      constructionSeed: config.constructionSeed,
      refs: {
        groupRef,
        detailGroupRef,
        radarDishRef,
        radarSweepRef,
        craneArmRef,
        blinkRefs,
        elapsedRef,
        lodSampleTimerRef,
        detailVisibleRef,
        lowTierFrameToggleRef,
      },
    });
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (isSelected) deselectEntity();
    else
      selectEntity({
        id: entityId,
        type: "SATELLITE",
        label: `${baseLabel} / ${label}`,
        status: "ONLINE",
        details: { Type: platformType, projectId: baseId },
      });
  };

  return (
    <group
      ref={groupRef}
      position={position}
      onClick={handleClick}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "auto")}
    >
      <PlatformDeck width={3.8} length={3.8} />

      <group ref={detailGroupRef}>
        {platformType === "radar" && (
          <group>
            <Box
              args={[1.2, 0.8, 1.2]}
              color={SATELLITE_PALETTE.structure}
              position={[-0.5, 0.5, -0.5]}
            />
            <RadarDish
              accentColor={accentColor}
              dishRef={radarDishRef}
              sweepRef={radarSweepRef}
            />
            <group position={[1.2, 0, 1.2]}>
              <StorageStack seed={config.storageSeed1} />
            </group>
          </group>
        )}

        {platformType === "construction" && (
          <group>
            <CraneSmall
              armRef={craneArmRef}
              registerBlinkRef={(mesh) => {
                blinkRefs.current[0] = mesh;
              }}
            />
            <group position={[1, 0, -1]}>
              <StorageStack seed={config.storageSeed2} />
            </group>
            <group position={[-1, 0, 1]}>
              <StorageStack seed={config.storageSeed3} />
            </group>
            <Box
              args={[0.8, 1.2, 0.8]}
              color={SATELLITE_PALETTE.structure}
              position={[-1, 0.6, -1]}
            />
            <Beacon
              position={[-1, 1.25, -1]}
              registerBlinkRef={(mesh) => {
                blinkRefs.current[1] = mesh;
              }}
            />
          </group>
        )}

        {platformType === "comms" && (
          <group>
            <Box
              args={[1.8, 0.7, 1.2]}
              color={SATELLITE_PALETTE.structure}
              position={[0, 0.45, 0]}
            />
            <group position={[0.6, 0.8, 0.4]}>
              <Cylinder
                args={[0.04, 0.08, 4]}
                color={SATELLITE_PALETTE.steel_light}
                position={[0, 2, 0]}
              />
              <Beacon
                position={[0, 4, 0]}
                color="#44aaff"
                registerBlinkRef={(mesh) => {
                  blinkRefs.current[0] = mesh;
                }}
              />
            </group>
            <group position={[-0.6, 0.8, -0.4]}>
              <Cylinder
                args={[0.03, 0.06, 3]}
                color={SATELLITE_PALETTE.steel_light}
                position={[0, 1.5, 0]}
              />
              <Beacon
                position={[0, 3, 0]}
                color="#44aaff"
                registerBlinkRef={(mesh) => {
                  blinkRefs.current[1] = mesh;
                }}
              />
            </group>
          </group>
        )}

        {(platformType === "intel" ||
          platformType === "archive" ||
          platformType === "tower") && (
          <group>
            <Box
              args={[2, 1.5, 2]}
              color={SATELLITE_PALETTE.structure}
              position={[0, 0.85, 0]}
            />
            <Box
              args={[1.5, 0.5, 1.5]}
              color={SATELLITE_PALETTE.steel_light}
              position={[0, 1.85, 0]}
            />
            <Beacon
              position={[0, 2.15, 0]}
              color={accentColor}
              registerBlinkRef={(mesh) => {
                blinkRefs.current[0] = mesh;
              }}
            />
          </group>
        )}
      </group>

      <SatelliteLabel
        label={label}
        accentColor={accentColor}
        isSelected={isSelected}
      />
    </group>
  );
}
