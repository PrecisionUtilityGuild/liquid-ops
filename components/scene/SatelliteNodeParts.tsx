"use client";

import { useMemo, type RefObject } from "react";
import { Text, Float } from "@react-three/drei";
import * as THREE from "three";
import { SeededRandom } from "./utils";
import { PooledBox as Box, PooledCylinder as Cylinder } from "./SharedPools";

export const SATELLITE_PALETTE = {
  deck: "#2a2a28",
  structure: "#3a3a36",
  steel_light: "#5a5a56",
  steel_dark: "#222220",
  warning: "#ccaadd",
  accent_default: "#8b9a6b",
};

export const TMP_WORLD_POS = new THREE.Vector3();

export const RadarDish = ({
  accentColor,
  dishRef,
  sweepRef,
}: {
  accentColor: string;
  dishRef: RefObject<THREE.Group | null>;
  sweepRef: RefObject<THREE.Mesh | null>;
}) => {
  return (
    <group position={[0, 0.5, 0]}>
      <Cylinder
        args={[0.05, 0.08, 1.0, 8]}
        color={SATELLITE_PALETTE.steel_light}
        position={[0, 0.5, 0]}
        receiveShadow={false}
      />
      <group ref={dishRef} position={[0, 1.0, 0]}>
        <Box
          args={[0.2, 0.3, 0.1]}
          color={SATELLITE_PALETTE.steel_dark}
          position={[0, 0, 0]}
          receiveShadow={false}
        />
        <group rotation={[0.4, 0, 0]} position={[0, 0.2, 0.1]}>
          <Cylinder
            args={[0.6, 0.1, 0.1, 16]}
            color={SATELLITE_PALETTE.steel_light}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, 0.05]}
            receiveShadow={false}
          />
          <Cylinder
            args={[0.02, 0.02, 0.6, 8]}
            color={accentColor}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, 0.3]}
            castShadow={false}
            receiveShadow={false}
          />
        </group>
      </group>
      <mesh
        ref={sweepRef}
        position={[0, 1.2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled
      >
        <ringGeometry args={[0.6, 0.8, 32, 1, 0, Math.PI / 2]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={0.4}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

export const Beacon = ({
  position,
  color = "#ff3333",
  registerBlinkRef,
}: {
  position: [number, number, number];
  color?: string;
  registerBlinkRef?: (mesh: THREE.Mesh | null) => void;
}) => {
  return (
    <mesh
      position={position}
      ref={registerBlinkRef}
      castShadow={false}
      receiveShadow={false}
      frustumCulled
    >
      <sphereGeometry args={[0.06, 8, 8]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
};

export const CraneSmall = ({
  armRef,
  registerBlinkRef,
}: {
  armRef: RefObject<THREE.Group | null>;
  registerBlinkRef?: (mesh: THREE.Mesh | null) => void;
}) => {
  return (
    <group position={[0, 0.2, 0]}>
      <Box
        args={[0.2, 0.2, 0.2]}
        color={SATELLITE_PALETTE.steel_dark}
        position={[0, 0, 0]}
      />
      <group ref={armRef}>
        <Box args={[0.15, 0.8, 0.15]} color="#c4a830" position={[0, 0.4, 0]} />
        <Box
          args={[0.8, 0.1, 0.1]}
          color="#c4a830"
          position={[0.3, 0.7, 0]}
          rotation={[0, 0, -0.2]}
        />
        <Cylinder
          args={[0.01, 0.01, 0.6]}
          color="#111"
          position={[0.6, 0.3, 0]}
        />
        <Beacon position={[0, 0.82, 0]} registerBlinkRef={registerBlinkRef} />
      </group>
    </group>
  );
};

export const StorageStack = ({ seed }: { seed: number }) => {
  const items = useMemo(() => {
    const rng = new SeededRandom(seed.toString());
    const count = rng.rangeInt(2, 4);
    return Array.from({ length: count }, (_, i) => ({
      color: rng.pick([
        SATELLITE_PALETTE.steel_dark,
        "#4a5a6a",
        "#5a4a3a",
        SATELLITE_PALETTE.warning,
      ]),
      position: [rng.range(-0.15, 0.15), i * 0.3, rng.range(-0.15, 0.15)] as [
        number,
        number,
        number,
      ],
      rotation: [0, rng.range(-0.4, 0.4), 0] as [number, number, number],
      size: [rng.range(0.3, 0.5), 0.25, rng.range(0.5, 0.7)] as [
        number,
        number,
        number,
      ],
    }));
  }, [seed]);

  return (
    <group position={[0, 0.15, 0]}>
      {items.map((item, i) => (
        <Box
          key={i}
          args={item.size}
          color={item.color}
          position={item.position}
          rotation={item.rotation}
        />
      ))}
    </group>
  );
};

export const PlatformDeck = ({
  width = 3,
  length = 3,
}: {
  width?: number;
  length?: number;
}) => (
  <group>
    <Box
      args={[width, 0.2, length]}
      color={SATELLITE_PALETTE.deck}
      position={[0, 0, 0]}
    />
    <Box
      args={[width - 0.4, 0.6, length - 0.4]}
      color={SATELLITE_PALETTE.steel_dark}
      position={[0, -0.4, 0]}
    />
    <Box
      args={[width * 0.8, 0.02, length * 0.8]}
      color={SATELLITE_PALETTE.steel_dark}
      position={[0, 0.111, 0]}
    />

    {[-1, 1].map((x) =>
      [-1, 1].map((z) => (
        <group
          key={`${x}-${z}`}
          position={[x * (width / 2 - 0.1), 0.3, z * (length / 2 - 0.1)]}
        >
          <Box args={[0.1, 0.4, 0.1]} color={SATELLITE_PALETTE.steel_light} />
          <Beacon position={[0, 0.25, 0]} color="#44ffaa" />
        </group>
      )),
    )}
  </group>
);

export const SatelliteLabel = ({
  label,
  accentColor,
  isSelected,
}: {
  label: string;
  accentColor: string;
  isSelected: boolean;
}) => (
  <Float speed={3} rotationIntensity={0.1} floatIntensity={0.5}>
    <Text
      position={[0, 3.5, 0]}
      fontSize={0.3}
      color={isSelected ? accentColor : "#ffffff"}
      anchorX="center"
      anchorY="middle"
      outlineWidth={0.03}
      outlineColor="#000"
      font="https://fonts.gstatic.com/s/syncopate/v12/pe0sMIuPIYBCpEV5eFdCBfe5.woff"
    >
      {label}
    </Text>
  </Float>
);
