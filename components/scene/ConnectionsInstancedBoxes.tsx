import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getBoxGeometry, getStandardMaterial } from "./SharedPools";

export interface InstanceTransform {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
}

export function InstancedBoxes({
  args,
  color,
  transforms,
  roughness = 0.7,
  metalness = 0.4,
  castShadow = true,
  receiveShadow = true,
}: {
  args: [number, number, number];
  color: string;
  transforms: InstanceTransform[];
  roughness?: number;
  metalness?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [width, height, depth] = args;
  const geometry = useMemo(
    () => getBoxGeometry(width, height, depth),
    [width, height, depth],
  );
  const material = useMemo(
    () => getStandardMaterial(color, roughness, metalness),
    [color, roughness, metalness],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    transforms.forEach((t, i) => {
      dummy.position.set(t.position[0], t.position[1], t.position[2]);
      if (t.rotation) dummy.rotation.set(t.rotation[0], t.rotation[1], t.rotation[2]);
      else dummy.rotation.set(0, 0, 0);
      if (t.scale) dummy.scale.set(t.scale[0], t.scale[1], t.scale[2]);
      else dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, transforms]);

  if (transforms.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, transforms.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled
    />
  );
}
