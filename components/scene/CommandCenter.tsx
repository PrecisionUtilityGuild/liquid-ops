"use client";

import { Canvas } from "@react-three/fiber";
import { MapControls } from "@react-three/drei";
import React, { Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import * as THREE from "three";
import { TacticalEnvironment } from "./Environment";
import { Motherbase } from "./Motherbase";
import { SatelliteNode } from "./SatelliteNode";
import { BaseConnections } from "./Connections";
import { RegisteredProject } from "../../store/project-store";
import { type QualityTier } from "../../store/perf-store";
import { PerformanceGovernor } from "./PerformanceGovernor";
import { usePerfTier, useProjects } from "@/hooks/store-selectors";
import {
  computeBasePositions,
  computeCameraPosition,
  generateSatellites,
} from "./command-center-layout";

const PostEffects = dynamic(
  () => import("./Effects").then((mod) => mod.PostEffects),
  { ssr: false, loading: () => null },
);

// --- Base Group ---
// Renders one complete Motherbase with its satellite constellation
const BaseGroup = React.memo(function BaseGroup({
  project,
  position,
}: {
  project: RegisteredProject;
  position: [number, number, number];
}) {
  // Re-calculate when project data changes
  const satellites = useMemo(() => generateSatellites(project), [project]);

  return (
    <group position={position}>
      <Motherbase
        projectId={project.id}
        codename={project.codename}
        projectName={project.name}
        accentColor={project.accentColor}
        stats={project.stats}
        path={project.path}
      />

      {satellites.map((node) => (
        <SatelliteNode
          key={node.label}
          position={node.offset as [number, number, number]}
          label={node.label}
          accentColor={node.defaultAccentColor}
          platformType={node.platformType}
          baseId={project.id}
          baseLabel={project.name || project.codename}
        />
      ))}

      <BaseConnections baseCenter={[0, 0, 0]} satellites={satellites} />
    </group>
  );
});

// --- Scene ---
function Scene({
  projects,
  qualityTier,
}: {
  projects: RegisteredProject[];
  qualityTier: QualityTier;
}) {
  const basePositions = useMemo(
    () => computeBasePositions(projects.length),
    [projects.length],
  );

  return (
    <>
      <TacticalEnvironment qualityTier={qualityTier} />
      {projects.map((project, i) => (
        <BaseGroup
          key={project.id}
          project={project}
          position={basePositions[i]}
        />
      ))}
      {qualityTier === "high" && <PostEffects qualityTier={qualityTier} />}
    </>
  );
}

export function CommandCenter() {
  const projects = useProjects();
  const qualityTier = usePerfTier();

  const basePositions = useMemo(
    () => computeBasePositions(projects.length),
    [projects.length],
  );

  const cameraPos = useMemo(
    () => computeCameraPosition(basePositions),
    [basePositions],
  );

  const cameraTarget = useMemo((): [number, number, number] => {
    if (basePositions.length === 0) return [0, 0, 0];
    const cx =
      basePositions.reduce((s, p) => s + p[0], 0) / basePositions.length;
    const cz =
      basePositions.reduce((s, p) => s + p[2], 0) / basePositions.length;
    return [cx, 0, cz];
  }, [basePositions]);

  const cameraConfig = useMemo(
    () => ({
      position: cameraPos,
      fov: 40,
      near: 0.1,
      far: 2000,
    }),
    [cameraPos],
  );

  const glConfig = useMemo(
    () => ({
      antialias: true,
      powerPreference: "high-performance" as const,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.2,
    }),
    [],
  );

  const dpr = useMemo(() => [1, 2] as [number, number], []);

  const maxDistance = useMemo(() => {
    if (basePositions.length <= 1) return 100;
    let maxDist = 0;
    for (const pos of basePositions) {
      const dist = Math.sqrt(pos[0] * pos[0] + pos[2] * pos[2]);
      maxDist = Math.max(maxDist, dist);
    }
    return Math.max(100, (maxDist + 30) * 2.5);
  }, [basePositions]);

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: "#87CEEB" }}>
      <Canvas shadows camera={cameraConfig} dpr={dpr} gl={glConfig}>
        <color attach="background" args={["#87CEEB"]} />
        <PerformanceGovernor />
        <Suspense fallback={null}>
          <Scene projects={projects} qualityTier={qualityTier} />
          <MapControls
            enableDamping
            dampingFactor={0.05}
            minDistance={15}
            maxDistance={maxDistance}
            maxPolarAngle={Math.PI / 2.3}
            minPolarAngle={Math.PI / 6}
            screenSpacePanning={false}
            target={cameraTarget}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
