import { RegisteredProject } from "../../store/project-store";
import { type SatelliteDef, type PlatformType } from "../../lib/scene-types";

const BASE_SPACING = 35;

export function computeBasePositions(count: number): [number, number, number][] {
  if (count === 0) return [];
  if (count === 1) return [[0, 0.5, 0]];
  if (count === 2)
    return [
      [-BASE_SPACING * 0.6, 0.5, 0],
      [BASE_SPACING * 0.6, 0.5, 0],
    ];
  if (count === 3)
    return [
      [0, 0.5, -BASE_SPACING * 0.4],
      [-BASE_SPACING * 0.6, 0.5, BASE_SPACING * 0.45],
      [BASE_SPACING * 0.6, 0.5, BASE_SPACING * 0.45],
    ];

  const positions: [number, number, number][] = [];
  const radius = BASE_SPACING * 0.6 * Math.max(1, count / 3);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    positions.push([Math.cos(angle) * radius, 0.5, Math.sin(angle) * radius]);
  }
  return positions;
}

export function computeCameraPosition(
  positions: [number, number, number][],
): [number, number, number] {
  if (positions.length <= 1) return [50, 40, 50];

  let maxDist = 0;
  for (const pos of positions) {
    const dist = Math.sqrt(pos[0] * pos[0] + pos[2] * pos[2]);
    maxDist = Math.max(maxDist, dist);
  }

  const viewDist = maxDist + 25;
  const height = viewDist * 0.7;
  return [viewDist, height, viewDist];
}

const LAYER_CONFIG: Record<
  string,
  { label: string; type: PlatformType; color: string }
> = {
  Entry: { label: "GATEWAY", type: "radar", color: "#8b9a6b" },
  Logic: { label: "CORE", type: "construction", color: "#b8956a" },
  Data: { label: "ARCHIVE", type: "archive", color: "#7a7668" },
  Utility: { label: "COMMS", type: "comms", color: "#6a8b7a" },
  Infrastructure: { label: "TOWER", type: "tower", color: "#8b6a6a" },
  Test: { label: "RANGE", type: "intel", color: "#6a7a8b" },
  Component: { label: "MODULES", type: "construction", color: "#b8956a" },
  Service: { label: "CORE", type: "tower", color: "#b8956a" },
  "Project Manifest": { label: "CONFIG", type: "radar", color: "#8b9a6b" },
  Other: { label: "ASSETS", type: "archive", color: "#7a7668" },
};

export function generateSatellites(project: RegisteredProject): SatelliteDef[] {
  const definitions: SatelliteDef[] = [];

  if (project.shadow?.topography) {
    const topo = project.shadow.topography;
    for (const layer of topo) {
      if (layer.count > 0 && LAYER_CONFIG[layer.classification]) {
        const config = LAYER_CONFIG[layer.classification];
        definitions.push({
          label: config.label,
          platformType: config.type,
          defaultAccentColor: config.color,
        });
      }
    }
    if (definitions.length === 0 && topo.length > 0) {
      definitions.push({
        label: "UNKNOWN",
        platformType: "radar",
        defaultAccentColor: "#8b9a6b",
      });
    }
  } else {
    definitions.push({
      label: "ALPHA",
      platformType: "radar",
      defaultAccentColor: "#8b9a6b",
    });
    definitions.push({
      label: "BRAVO",
      platformType: "comms",
      defaultAccentColor: "#6a8b7a",
    });

    const fileCount = project.stats?.files || 0;
    if (fileCount > 50)
      definitions.push({
        label: "CHARLIE",
        platformType: "construction",
        defaultAccentColor: "#b8956a",
      });
    if (fileCount > 200) {
      definitions.push({
        label: "DELTA",
        platformType: "intel",
        defaultAccentColor: "#6a7a8b",
      });
      definitions.push({
        label: "ECHO",
        platformType: "archive",
        defaultAccentColor: "#7a7668",
      });
    }
    if (fileCount > 500)
      definitions.push({
        label: "FOXTROT",
        platformType: "tower",
        defaultAccentColor: "#8b6a6a",
      });
  }

  const count = definitions.length;
  const radius = 14;
  const secondaryRadius = 24;

  return definitions.map((def, i) => {
    const useSecondary = count > 6 && i >= 6;
    const currentRadius = useSecondary ? secondaryRadius : radius;
    const ringCount = useSecondary ? count - 6 : Math.min(count, 6);
    const ringIndex = useSecondary ? i - 6 : i;

    const angle = (ringIndex / ringCount) * Math.PI * 2;
    return {
      ...def,
      offset: [
        Math.cos(angle) * currentRadius,
        0,
        Math.sin(angle) * currentRadius,
      ] as [number, number, number],
    };
  });
}
