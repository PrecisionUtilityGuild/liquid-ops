"use client";

/**
 * SharedPools — Module-level geometry and material caches for the 3D scene.
 *
 * Problem: Every <boxGeometry> / <cylinderGeometry> / <meshStandardMaterial>
 * JSX element creates a NEW Three.js object.  When Box/Cylinder helpers are
 * used hundreds of times across Motherbase, SatelliteNode, and Connections,
 * we end up with hundreds of duplicate geometry & material GPU objects.
 *
 * Solution: Cache geometries by their dimensional key and materials by their
 * visual-property key.  Expose drop-in <PooledBox> and <PooledCylinder>
 * components that attach cached refs instead of creating new ones.
 */

import { useMemo } from "react";
import * as THREE from "three";

// ---------------------------------------------------------------------------
// Geometry Pool
// ---------------------------------------------------------------------------

const geometryCache = new Map<string, THREE.BufferGeometry>();

/**
 * Returns a shared BoxGeometry for the given (w, h, d) dimensions.
 * All callers with the same args get the exact same GPU geometry.
 */
export function getBoxGeometry(
  w: number,
  h: number,
  d: number,
): THREE.BoxGeometry {
  const key = `box:${w}:${h}:${d}`;
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    geometryCache.set(key, geo);
  }
  return geo as THREE.BoxGeometry;
}

/**
 * Returns a shared CylinderGeometry for the given parameters.
 */
function getCylinderGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number = 16,
): THREE.CylinderGeometry {
  const key = `cyl:${radiusTop}:${radiusBottom}:${height}:${radialSegments}`;
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = new THREE.CylinderGeometry(
      radiusTop,
      radiusBottom,
      height,
      radialSegments,
    );
    geometryCache.set(key, geo);
  }
  return geo as THREE.CylinderGeometry;
}

// ---------------------------------------------------------------------------
// Material Pool
// ---------------------------------------------------------------------------

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Returns a shared MeshStandardMaterial for the given visual properties.
 * Keyed by color + roughness + metalness so identical-looking materials share one GPU program.
 */
export function getStandardMaterial(
  color: string,
  roughness: number,
  metalness: number,
): THREE.MeshStandardMaterial {
  const key = `std:${color}:${roughness}:${metalness}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    materialCache.set(key, mat);
  }
  return mat;
}

// ---------------------------------------------------------------------------
// Pooled Components — drop-in replacements for the old Box / Cylinder helpers
// ---------------------------------------------------------------------------

interface PooledBoxProps {
  args: [number, number, number];
  color: string;
  position?: [number, number, number] | THREE.Vector3;
  rotation?: [number, number, number] | THREE.Euler;
  castShadow?: boolean;
  receiveShadow?: boolean;
  frustumCulled?: boolean;
  roughness?: number;
  metalness?: number;
}

/**
 * Drop-in replacement for the per-file Box helper.
 * Uses cached geometry + cached material instead of creating new ones.
 */
export const PooledBox = ({
  args,
  color,
  position,
  rotation,
  castShadow = true,
  receiveShadow = true,
  frustumCulled = true,
  roughness = 0.7,
  metalness = 0.4,
}: PooledBoxProps) => {
  const [width, height, depth] = args;
  const geometry = useMemo(
    () => getBoxGeometry(width, height, depth),
    [width, height, depth],
  );
  const material = useMemo(
    () => getStandardMaterial(color, roughness, metalness),
    [color, roughness, metalness],
  );

  return (
    <mesh
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={frustumCulled}
      geometry={geometry}
      material={material}
    />
  );
};

interface PooledCylinderProps {
  args: [number, number, number, number?];
  color: string;
  position?: [number, number, number] | THREE.Vector3;
  rotation?: [number, number, number] | THREE.Euler;
  castShadow?: boolean;
  receiveShadow?: boolean;
  frustumCulled?: boolean;
  roughness?: number;
  metalness?: number;
}

/**
 * Drop-in replacement for the per-file Cylinder helper.
 * Uses cached geometry + cached material instead of creating new ones.
 */
export const PooledCylinder = ({
  args,
  color,
  position,
  rotation,
  castShadow = true,
  receiveShadow = true,
  frustumCulled = true,
  roughness = 0.6,
  metalness = 0.5,
}: PooledCylinderProps) => {
  const [radiusTop, radiusBottom, height, radialSegments] = args;
  const geometry = useMemo(
    () =>
      getCylinderGeometry(
        radiusTop,
        radiusBottom,
        height,
        radialSegments ?? 16,
      ),
    [radiusTop, radiusBottom, height, radialSegments],
  );
  const material = useMemo(
    () => getStandardMaterial(color, roughness, metalness),
    [color, roughness, metalness],
  );

  return (
    <mesh
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={frustumCulled}
      geometry={geometry}
      material={material}
    />
  );
};
