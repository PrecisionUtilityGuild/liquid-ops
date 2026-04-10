"use client";

import { useMemo } from "react";
import { type ThreeEvent } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useGameStore } from "../../store/game-store";
import { useChatStore } from "../../store/chat-store";
import { SeededRandom } from "./utils";
import { PooledBox as Box } from "./SharedPools";
import {
  HabitationModule,
  LogisticsModule,
  MOTHERBASE_PALETTE,
  PowerModule,
} from "./MotherbaseModules";
import { CommandSpire } from "./MotherbaseCommandSpire";

export interface MotherbaseProps {
  projectId: string;
  codename: string;
  projectName: string;
  accentColor: string;
  stats: { files: number; symbols: number } | null;
  path: string;
}

export function Motherbase({
  projectId,
  codename,
  projectName,
  accentColor,
  stats,
  path,
}: MotherbaseProps) {
  const isSelected = useGameStore((s) => s.selectedEntity?.id === projectId);
  const chatSession = useChatStore((s) => s.getSession(projectId));
  const isActive = chatSession.status === "streaming";

  const selectEntity = useGameStore((s) => s.selectEntity);
  const deselectEntity = useGameStore((s) => s.deselectEntity);

  const config = useMemo(() => {
    const rng = new SeededRandom(projectId);
    const modules: { type: string; x: number; z: number; seed: number }[] = [];
    const gridSize = 2.2;
    const possibleTypes = ["Logistics", "Habitation", "Power", "Empty"];

    for (let x = -1; x <= 1; x++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && z === 0) continue;

        let type = rng.pick(possibleTypes);
        if (stats && stats.files > 100 && rng.chance(0.3)) type = "Logistics";
        if (type === "Empty" && rng.chance(0.5)) type = "Power";

        modules.push({
          type,
          x: x * gridSize,
          z: z * gridSize,
          seed: rng.next(),
        });
      }
    }
    return { layout: modules };
  }, [projectId, stats]);

  const handlePointerOver = () => {
    document.body.style.cursor = "pointer";
  };
  const handlePointerOut = () => {
    document.body.style.cursor = "auto";
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (isSelected) deselectEntity();
    else
      selectEntity({
        id: projectId,
        type: "MOTHERBASE",
        label: projectName || codename,
        status: "ONLINE",
        details: {
          Project: projectName,
          Codename: codename,
          Files: stats?.files ?? "—",
          Symbols: stats?.symbols ?? "—",
          projectId,
          path,
        },
      });
  };

  return (
    <group
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      <Box
        args={[7.2, 0.5, 7.2]}
        color={MOTHERBASE_PALETTE.deck}
        position={[0, -0.25, 0]}
      />

      <Box
        args={[7.0, 0.5, 1.0]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[0, -0.6, 3.0]}
      />
      <Box
        args={[7.0, 0.5, 1.0]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[0, -0.6, -3.0]}
      />
      <Box
        args={[1.0, 0.5, 6.0]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[3.0, -0.6, 0]}
      />
      <Box
        args={[1.0, 0.5, 6.0]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[-3.0, -0.6, 0]}
      />

      <CommandSpire accentColor={accentColor} isSelected={isSelected} />

      {config.layout.map((mod, i) => (
        <group key={i} position={[mod.x, 0, mod.z]}>
          {mod.type === "Logistics" && <LogisticsModule seed={mod.seed} />}
          {mod.type === "Habitation" && <HabitationModule seed={mod.seed} />}
          {mod.type === "Power" && (
            <PowerModule seed={mod.seed} accentColor={accentColor} />
          )}
          {mod.type === "Empty" && (
            <Box
              args={[1.0, 0.1, 1.0]}
              color={MOTHERBASE_PALETTE.steel_dark}
              position={[0, 0.05, 0]}
            />
          )}
        </group>
      ))}

      {isActive && (
        <group position={[0, 2.0, 0]}>
          <mesh>
            <sphereGeometry args={[2.5, 32, 32]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.05} />
          </mesh>
          <mesh castShadow={false} receiveShadow={false} frustumCulled>
            <sphereGeometry args={[2.45, 32, 32]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={0.1}
              wireframe
            />
          </mesh>
        </group>
      )}

      <group position={[0, 0.25, 0]}>
        <Box
          args={[7.1, 0.5, 0.1]}
          color={MOTHERBASE_PALETTE.steel_light}
          position={[0, 0, 3.55]}
        />
        <Box
          args={[7.1, 0.5, 0.1]}
          color={MOTHERBASE_PALETTE.steel_light}
          position={[0, 0, -3.55]}
        />
        <Box
          args={[0.1, 0.5, 7.1]}
          color={MOTHERBASE_PALETTE.steel_light}
          position={[3.55, 0, 0]}
        />
        <Box
          args={[0.1, 0.5, 7.1]}
          color={MOTHERBASE_PALETTE.steel_light}
          position={[-3.55, 0, 0]}
        />
      </group>

      <Text
        position={[0, 4.0, 2.5]}
        fontSize={0.3}
        color={accentColor}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.02}
        outlineColor={MOTHERBASE_PALETTE.accent_dark}
      >
        {projectName || codename}
      </Text>
      <Text
        position={[0, 3.55, 2.5]}
        fontSize={0.16}
        color={MOTHERBASE_PALETTE.steel_light}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.01}
        outlineColor={MOTHERBASE_PALETTE.accent_dark}
      >
        {codename}
      </Text>
    </group>
  );
}
