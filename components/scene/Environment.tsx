"use client";

import { useRef, useMemo, useEffect } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Sky, useTexture, Stars, Sparkles } from "@react-three/drei";
import type { QualityTier } from "../../store/perf-store";
import { oceanFragmentShader, oceanVertexShader } from "./Environment.shaders";

const WATER_NORMAL =
  "https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/water/Water_1_M_Normal.jpg";

function AnimatedOcean({ qualityTier }: { qualityTier: QualityTier }) {
  void qualityTier;
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const normalMap = useTexture(WATER_NORMAL, (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  });

  // Keep segments static to prevent geometry disposal/recreation during quality shifts
  const segments = 96;

  // Use a ref for uniforms to avoid immutability violations in useFrame
  // We initialize it once and update it via the material ref
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.7, 0.45, 0.5).normalize() },
      uNormalMap: { value: normalMap },
    }),
    [normalMap],
  );

  // Sync normalMap to uniforms when it changes
  useEffect(() => {
    if (normalMap && materialRef.current) {
      materialRef.current.uniforms.uNormalMap.value = normalMap;
    }
  }, [normalMap]);

  useFrame((_, delta) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value += delta;
    }
  });

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.15, 0]}
      frustumCulled
    >
      <planeGeometry args={[2000, 2000, segments, segments]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={oceanVertexShader}
        fragmentShader={oceanFragmentShader}
        uniforms={uniforms}
        side={THREE.FrontSide}
      />
    </mesh>
  );
}

export function TacticalEnvironment({
  qualityTier,
}: {
  qualityTier: QualityTier;
}) {
  const isLow = qualityTier === "low";
  const isMedium = qualityTier === "medium";
  const starCount = isLow ? 0 : isMedium ? 2200 : 5000;
  const sparklesPrimary = isLow ? 0 : isMedium ? 80 : 150;
  const sparklesSecondary = isLow ? 0 : isMedium ? 40 : 80;

  return (
    <>
      <AnimatedOcean qualityTier={qualityTier} />

      <Sky
        distance={450000}
        sunPosition={[100, 60, 80]}
        inclination={0}
        azimuth={0.25}
        turbidity={2}
        rayleigh={1}
        mieCoefficient={0.005}
        mieDirectionalG={0.8}
      />

      <group visible={!isLow}>
        <Stars
          radius={1000}
          depth={50}
          count={starCount}
          factor={4}
          saturation={0}
          fade
          speed={isMedium ? 0.7 : 1}
        />
      </group>

      {/* Floating ambient intelligence/data motes - subtle and stable */}
      <group visible={!isLow}>
        <Sparkles
          count={sparklesPrimary}
          scale={[200, 20, 200]}
          size={2}
          color="#ffffff"
          position={[0, 10, 0]}
          speed={isMedium ? 0.14 : 0.2}
          opacity={0.3}
          noise={0.5}
        />
        <Sparkles
          count={sparklesSecondary}
          scale={[100, 40, 100]}
          size={5}
          color="#87CEEB"
          position={[0, 20, 0]}
          speed={isMedium ? 0.06 : 0.1}
          opacity={0.2}
          noise={1}
        />
      </group>

      {/* Atmospheric fog — sky blue to blend ocean into horizon */}
      <fog attach="fog" args={["#87CEEB", 300, 1500]} />

      {/* Hemisphere light — blue sky above, green-brown ground bounce */}
      <hemisphereLight args={["#87CEEB", "#445533", 0.6]} />

      {/* Subtle ambient fill */}
      <ambientLight intensity={0.3} color="#c0d0e0" />

      {/* Primary sun — directional with shadow */}
      <directionalLight
        position={[100, 60, 80]}
        intensity={3.5}
        color="#fff8e7"
        castShadow={!isLow}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-100}
        shadow-camera-right={100}
        shadow-camera-top={100}
        shadow-camera-bottom={-100}
        shadow-camera-near={0.5}
        shadow-camera-far={500}
        shadow-bias={-0.0002}
      />
    </>
  );
}
