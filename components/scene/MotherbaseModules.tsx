"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SeededRandom } from "./utils";
import { PooledBox as Box, PooledCylinder as Cylinder } from "./SharedPools";

export const MOTHERBASE_PALETTE = {
  deck: "#2a2a28",
  structure: "#3a3a36",
  accent_dark: "#1a1a18",
  steel_light: "#5a5a56",
  steel_dark: "#222220",
  window_off: "#112211",
  window_on: "#aaddcc",
  rust: "#5a3a2a",
  warning: "#ccaadd",
  glow_blue: "#44aaff",
};

export const LogisticsModule = ({ seed }: { seed: number }) => {
  const config = useMemo(() => {
    const rng = new SeededRandom(seed.toString());
    const containers = Array.from({ length: rng.rangeInt(2, 5) }, (_, i) => ({
      x: rng.range(-0.6, 0.6),
      z: rng.range(-0.6, 0.6),
      y: 0.1 + 0.25 * (i % 2) + 0.125,
      rot: rng.pick([0, Math.PI / 2]),
      color: rng.pick([
        MOTHERBASE_PALETTE.rust,
        MOTHERBASE_PALETTE.steel_dark,
        "#4a5a6a",
      ]),
    }));
    const craneRot = rng.range(0, Math.PI);
    return { containers, craneRot };
  }, [seed]);

  return (
    <group>
      <Box
        args={[1.8, 0.1, 1.8]}
        color={MOTHERBASE_PALETTE.deck}
        position={[0, 0.05, 0]}
      />
      {config.containers.map((c, i) => (
        <Box
          key={i}
          args={[0.5, 0.25, 0.8]}
          color={c.color}
          position={[c.x, c.y, c.z]}
          rotation={[0, c.rot, 0]}
        />
      ))}
      <group position={[0.8, 0.1, 0.8]} rotation={[0, config.craneRot, 0]}>
        <Box
          args={[0.1, 1.2, 0.1]}
          color={MOTHERBASE_PALETTE.warning}
          position={[0, 0.6, 0]}
        />
        <Box
          args={[0.6, 0.05, 0.05]}
          color={MOTHERBASE_PALETTE.warning}
          position={[0.2, 1.1, 0]}
          rotation={[0, 0, -0.2]}
        />
      </group>
    </group>
  );
};

export const HabitationModule = ({ seed }: { seed: number }) => {
  const floors = useMemo(() => {
    const rng = new SeededRandom(seed.toString());
    return rng.rangeInt(1, 3);
  }, [seed]);

  return (
    <group>
      <Box
        args={[1.6, 0.1, 1.6]}
        color={MOTHERBASE_PALETTE.deck}
        position={[0, 0.05, 0]}
      />
      <Box
        args={[1.2, floors * 0.6, 1.2]}
        color={MOTHERBASE_PALETTE.structure}
        position={[0, 0.1 + floors * 0.3, 0]}
      />
      {Array.from({ length: floors }).map((_, i) => (
        <group key={i} position={[0, 0.1 + 0.3 + i * 0.6, 0]}>
          {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((rot, j) => (
            <group key={j} rotation={[0, rot, 0]}>
              <Box
                args={[1.0, 0.2, 0.05]}
                color={MOTHERBASE_PALETTE.window_on}
                position={[0, 0, 0.61]}
                castShadow={false}
              />
            </group>
          ))}
        </group>
      ))}
      <Box
        args={[0.8, 0.1, 0.8]}
        color={MOTHERBASE_PALETTE.steel_light}
        position={[0, 0.1 + floors * 0.6 + 0.05, 0]}
      />
    </group>
  );
};

export const PowerModule = ({
  seed,
  accentColor,
}: {
  seed: number;
  accentColor: string;
}) => {
  const fanSpeed = useMemo(() => {
    const rng = new SeededRandom(seed.toString());
    return rng.range(2, 5);
  }, [seed]);
  const fanRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (fanRef.current) {
      fanRef.current.rotation.y = state.clock.elapsedTime * fanSpeed;
    }
  });

  return (
    <group>
      <Box
        args={[1.8, 0.2, 1.8]}
        color={MOTHERBASE_PALETTE.structure}
        position={[0, 0.1, 0]}
      />

      <Cylinder
        args={[0.6, 0.6, 0.8, 16]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[0, 0.5, 0]}
      />

      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((rot, i) => (
        <group key={i} rotation={[0, rot, 0]}>
          <Box
            args={[0.2, 0.6, 0.2]}
            color={MOTHERBASE_PALETTE.steel_light}
            position={[0.7, 0.4, 0]}
          />
          <Box
            args={[0.5, 0.1, 0.1]}
            color={MOTHERBASE_PALETTE.steel_light}
            position={[0.4, 0.2, 0]}
          />
        </group>
      ))}

      <group position={[0, 0.91, 0]}>
        <Cylinder
          args={[0.5, 0.5, 0.05, 16]}
          color={MOTHERBASE_PALETTE.steel_light}
          position={[0, 0, 0]}
        />
        <group ref={fanRef} position={[0, 0.03, 0]}>
          <Box
            args={[0.9, 0.02, 0.1]}
            color={accentColor}
            position={[0, 0, 0]}
          />
          <Box
            args={[0.1, 0.02, 0.9]}
            color={accentColor}
            position={[0, 0, 0]}
          />
        </group>
      </group>
    </group>
  );
};
