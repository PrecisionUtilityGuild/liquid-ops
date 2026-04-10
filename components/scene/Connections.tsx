import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PooledBox as Box } from "./SharedPools";
import { SatelliteDef } from "../../lib/scene-types";
import {
  InstancedBoxes,
  type InstanceTransform,
} from "./ConnectionsInstancedBoxes";

// --- Constants ---
const BRIDGE_HEIGHT = 0.5; // Height of the walking platform
const TRUSS_HEIGHT = 0.4;
const PYLON_INTERVAL = 6;

const PALETTE = {
  steel_dark: "#222220",
  steel_light: "#5a5a56",
  walkway: "#1a1a18",
  pulse: "#44aaff",
};

// --- Bridge Segment ---
function TrussBridge({
  start,
  end,
}: {
  start: [number, number, number];
  end: [number, number, number];
}) {
  const { position, rotation, length } = useMemo(() => {
    const sx = start[0],
      sz = start[2];
    const ex = end[0],
      ez = end[2];
    const dx = ex - sx;
    const dz = ez - sz;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dx, dz);
    return {
      position: [(sx + ex) / 2, BRIDGE_HEIGHT, (sz + ez) / 2] as [
        number,
        number,
        number,
      ],
      rotation: [0, angle, 0] as [number, number, number],
      length: dist,
    };
  }, [start, end]);

  const segmentCount = Math.ceil(length / 2);
  const segmentLength = length / segmentCount;
  const pulseRef = useRef<THREE.Mesh>(null);
  const beaconRefs = useRef<(THREE.Mesh | null)[]>([]);

  const verticalPostTransforms = useMemo(() => {
    const out: InstanceTransform[] = [];
    [-0.35, 0.35].forEach((side) => {
      for (let i = 0; i <= segmentCount; i++) {
        out.push({
          position: [side, TRUSS_HEIGHT / 2, -length / 2 + i * segmentLength],
        });
      }
    });
    return out;
  }, [length, segmentCount, segmentLength]);

  const diagonalBraceTransforms = useMemo(() => {
    const out: InstanceTransform[] = [];
    const diagLen = Math.sqrt(segmentLength ** 2 + TRUSS_HEIGHT ** 2);
    const diagRot: [number, number, number] = [
      Math.atan(segmentLength / TRUSS_HEIGHT),
      0,
      0,
    ];
    [-0.35, 0.35].forEach((side) => {
      for (let i = 0; i < segmentCount; i++) {
        out.push({
          position: [
            side,
            TRUSS_HEIGHT / 2,
            -length / 2 + i * segmentLength + segmentLength / 2,
          ],
          rotation: diagRot,
          scale: [1, diagLen / 0.04, 1],
        });
      }
    });
    return out;
  }, [length, segmentCount, segmentLength]);

  const pylonTransforms = useMemo(() => {
    const out: InstanceTransform[] = [];
    const count = Math.floor(length / PYLON_INTERVAL);
    for (let i = 0; i < count; i++) {
      out.push({
        position: [0, -2, -length / 2 + (i + 1) * PYLON_INTERVAL],
      });
    }
    return out;
  }, [length]);

  const pylonCapTransforms = useMemo(() => {
    return pylonTransforms.map((t) => ({
      position: [t.position[0], t.position[1] + 1.5, t.position[2]] as [
        number,
        number,
        number,
      ],
    }));
  }, [pylonTransforms]);

  useFrame((state) => {
    const t = state.clock.elapsedTime * 1.5;
    if (pulseRef.current) {
      pulseRef.current.position.z = ((t % 1) - 0.5) * length;
      pulseRef.current.scale.x = 1 + Math.sin(t * 10) * 0.2;
    }
    const beaconVisible = Math.floor(t) % 2 === 0;
    for (const beacon of beaconRefs.current) {
      if (beacon) beacon.visible = beaconVisible;
    }
  });

  return (
    <group>
      {/* Main grouping at center/rotation */}
      <group position={position} rotation={rotation}>
        {/* Walkway with detail pattern */}
        <Box
          args={[0.6, 0.1, length]}
          color={PALETTE.walkway}
          position={[0, 0, 0]}
        />
        <Box
          args={[0.5, 0.01, length]}
          color="#000000"
          position={[0, 0.055, 0]}
        />

        {/* Animated pulses */}
        <mesh
          ref={pulseRef}
          position={[0, 0.06, 0]}
          frustumCulled
          castShadow={false}
          receiveShadow={false}
        >
          <boxGeometry args={[0.4, 0.02, 2]} />
          <meshBasicMaterial
            color={PALETTE.pulse}
            toneMapped={false}
            transparent
            opacity={0.6}
          />
        </mesh>

        {/* Side Trusses */}
        {[-0.35, 0.35].map((side, sIdx) => (
          <group key={sIdx} position={[side, 0.2, 0]}>
            <Box
              args={[0.1, 0.1, length]}
              color={PALETTE.steel_light}
              position={[0, TRUSS_HEIGHT, 0]}
            />
            <Box
              args={[0.1, 0.1, length]}
              color={PALETTE.steel_dark}
              position={[0, -0.1, 0]}
            />
          </group>
        ))}
        <InstancedBoxes
          args={[0.06, TRUSS_HEIGHT + 0.2, 0.06]}
          color={PALETTE.steel_dark}
          transforms={verticalPostTransforms}
        />
        {/* Base diagonal box is unit-height; stretch with scale.y in matrix */}
        <InstancedBoxes
          args={[0.04, 0.04, 0.04]}
          color={PALETTE.steel_light}
          transforms={diagonalBraceTransforms}
        />

        {/* Pylons to water */}
        <InstancedBoxes
          args={[1.2, 4, 1.2]}
          color={PALETTE.steel_dark}
          transforms={pylonTransforms}
        />
        <InstancedBoxes
          args={[1.6, 0.4, 0.6]}
          color={PALETTE.steel_light}
          transforms={pylonCapTransforms}
        />
        {pylonTransforms.map((t, i) => (
          <mesh
            key={`pb-${i}`}
            position={[t.position[0], t.position[1] + 1.7, t.position[2]]}
            ref={(node) => {
              beaconRefs.current[i] = node;
            }}
            frustumCulled
            castShadow={false}
            receiveShadow={false}
          >
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshBasicMaterial color="#ffcc00" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// --- Main Connections Component ---

interface BaseConnectionsProps {
  baseCenter: [number, number, number];
  satellites: SatelliteDef[];
}

export function BaseConnections({
  baseCenter,
  satellites,
}: BaseConnectionsProps) {
  return (
    <group>
      {satellites.map(
        (node, i) =>
          node.offset && (
            <TrussBridge
              key={i}
              start={baseCenter}
              end={[
                baseCenter[0] + node.offset[0],
                node.offset[1],
                baseCenter[2] + node.offset[2],
              ]}
            />
          ),
      )}
    </group>
  );
}
