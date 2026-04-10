"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import * as THREE from "three";
import { PooledBox as Box, PooledCylinder as Cylinder } from "./SharedPools";
import { MOTHERBASE_PALETTE } from "./MotherbaseModules";

export const CommandSpire = ({
  accentColor,
  isSelected,
}: {
  accentColor: string;
  isSelected: boolean;
}) => {
  const ringRef1 = useRef<THREE.Group>(null);
  const ringRef2 = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ringRef1.current) {
      ringRef1.current.rotation.x = Math.sin(t * 0.5) * 0.2;
      ringRef1.current.rotation.y = t * 0.4;
    }
    if (ringRef2.current) {
      ringRef2.current.rotation.x = -Math.sin(t * 0.3) * 0.3;
      ringRef2.current.rotation.y = -t * 0.2;
    }
  });

  return (
    <group>
      <Box
        args={[2.2, 0.5, 2.2]}
        color={MOTHERBASE_PALETTE.structure}
        position={[0, 0.25, 0]}
      />
      <Cylinder
        args={[1.2, 1.8, 0.8, 8]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[0, 0.9, 0]}
      />
      <Box
        args={[1.2, 2.5, 1.2]}
        color={MOTHERBASE_PALETTE.steel_dark}
        position={[0, 1.5, 0]}
      />
      <Box
        args={[1.25, 2.0, 1.25]}
        color={isSelected ? accentColor : MOTHERBASE_PALETTE.steel_dark}
        position={[0, 1.5, 0]}
      />

      <group position={[0, 2.0, 0]}>
        <group ref={ringRef1}>
          <mesh>
            <torusGeometry args={[1.8, 0.05, 16, 32]} />
            <meshBasicMaterial
              color={isSelected ? accentColor : MOTHERBASE_PALETTE.glow_blue}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[1.8, 0, 0]}
            castShadow={false}
            receiveShadow={false}
            frustumCulled
          >
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
        <group ref={ringRef2}>
          <mesh castShadow={false} receiveShadow={false} frustumCulled>
            <torusGeometry args={[2.3, 0.02, 16, 64]} />
            <meshBasicMaterial color={MOTHERBASE_PALETTE.steel_light} />
          </mesh>
        </group>
      </group>

      <group position={[0, 2.8, 0]}>
        <Cylinder
          args={[1.6, 1.0, 0.5, 8]}
          color={MOTHERBASE_PALETTE.structure}
          position={[0, 0, 0]}
        />
        <Cylinder
          args={[1.62, 1.02, 0.1, 8]}
          color={isSelected ? accentColor : MOTHERBASE_PALETTE.window_off}
          position={[0, 0.1, 0]}
        />
      </group>

      <Cylinder
        args={[0.05, 0.15, 2.5, 4]}
        color={MOTHERBASE_PALETTE.steel_light}
        position={[0, 4.3, 0]}
      />
      <mesh
        position={[0, 5.6, 0]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled
      >
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ff3333" toneMapped={false} />
      </mesh>

      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.2}>
        <group position={[0, 5.0, 0]} rotation={[0.5, 0, 0]}>
          <Cylinder
            args={[0.8, 0, 0.2, 16]}
            color={accentColor}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      </Float>
    </group>
  );
};
