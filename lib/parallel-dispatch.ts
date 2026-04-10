import path from "node:path";

// Dynamic import indirection avoids Turbopack static resolution errors for file-linked deps.
const SHADOW_PKG = ["@precisionutilityguild", "liquid-shadow"].join("/");

const ACTIVE_STATUSES = new Set([
  "planned",
  "in-progress",
  "verifying",
  "suspended",
]);

interface MissionNode {
  id: number;
  name: string;
  status: string;
  files: string[];
}

export interface DispatchPlanMission {
  id: number;
  name: string;
  status: string;
  workingSetSize: number;
}

export interface DispatchPlanWave {
  waveIndex: number;
  missions: DispatchPlanMission[];
}

export interface DispatchPlanPayload {
  parentMissionId?: number;
  missionIds: number[];
  childMissions: Array<{
    id: number;
    name: string;
    status: string;
    fileCount: number;
  }>;
  waves: DispatchPlanWave[];
  overlapMatrix: Array<{
    missionA: number;
    missionB: number;
    sharedFiles: string[];
  }>;
  externalClaims: Array<{
    filePath: string;
    claimedByMissionId: number;
    claimedByMissionName: string | null;
    claimedByMissionStatus: string | null;
    claimedByMissionBranch: string | null;
  }>;
  summary: string;
}

export interface BuildDispatchPlanArgs {
  repoPath: string;
  parentMissionId?: number;
  missionIds?: number[];
  includeClaimCheck?: boolean;
}

export interface ClaimResult {
  missionId: number;
  workingSet: string[];
  claimed: string[];
  conflicts: Array<{
    filePath: string;
    byMissionId: number;
    byMissionName: string | null;
    byMissionStatus: string | null;
    byMissionBranch: string | null;
  }>;
}

type ShadowRepos = {
  missions: {
    findById: (missionId: number) => { id: number; name: string } | undefined;
    findByIds: (missionIds: number[]) => Array<{
      id: number;
      name: string;
      status: string;
    }>;
    findByParentId: (parentMissionId: number) => Array<{
      id: number;
      name: string;
      status: string;
    }>;
    getWorkingSet: (missionId: number) => Array<{ file_path: string }>;
  };
  claims: {
    db?: {
      exec: (sql: string) => void;
      inTransaction?: boolean;
    };
    getClaimsByFiles: (filePaths: string[]) => Array<{
      file_path: string;
      mission_id: number;
      mission_name: string | null;
      mission_status: string | null;
      mission_branch: string | null;
    }>;
    claimFile: (
      filePath: string,
      missionId: number,
    ) => {
      status: "claimed" | "already_claimed" | "conflict";
      claim: {
        mission_id: number;
        mission_name: string | null;
        mission_status: string | null;
        mission_branch: string | null;
      };
    };
    releaseFile: (
      filePath: string,
      missionId?: number,
    ) => {
      released: boolean;
      reason?: "not_found" | "not_owner";
      claim?: {
        mission_id: number;
        mission_name: string | null;
        mission_status: string | null;
        mission_branch: string | null;
      };
    };
  };
};

async function getShadowRepos(repoPath: string): Promise<ShadowRepos> {
  const shadow = await import(/* webpackIgnore: true */ SHADOW_PKG);
  const factory = (
    shadow as unknown as {
      RepositoryFactory: {
        getInstance: (repoPath: string) => ShadowRepos;
      };
    }
  ).RepositoryFactory;
  return factory.getInstance(repoPath);
}

function normalizeFilePath(repoPath: string, filePath: string): string {
  return path.isAbsolute(filePath) ? filePath : path.join(repoPath, filePath);
}

function uniqueInts(values: number[] | undefined): number[] {
  if (!values) return [];
  return [...new Set(values.filter((value) => Number.isInteger(value)))];
}

function computeOverlapMatrix(nodes: MissionNode[]): Array<{
  missionA: number;
  missionB: number;
  sharedFiles: string[];
}> {
  const overlaps: Array<{
    missionA: number;
    missionB: number;
    sharedFiles: string[];
  }> = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const left = nodes[i];
    const leftSet = new Set(left.files);

    for (let j = i + 1; j < nodes.length; j += 1) {
      const right = nodes[j];
      const shared = right.files.filter((filePath) => leftSet.has(filePath));
      if (shared.length === 0) continue;

      overlaps.push({
        missionA: left.id,
        missionB: right.id,
        sharedFiles: [...new Set(shared)].sort(),
      });
    }
  }

  return overlaps;
}

function colorIntoWaves(
  nodes: MissionNode[],
  overlaps: Array<{ missionA: number; missionB: number }>,
): Array<{ wave: number; missionIds: number[] }> {
  if (nodes.length === 0) return [];

  const adjacency = new Map<number, Set<number>>();
  for (const node of nodes) adjacency.set(node.id, new Set<number>());

  for (const edge of overlaps) {
    adjacency.get(edge.missionA)?.add(edge.missionB);
    adjacency.get(edge.missionB)?.add(edge.missionA);
  }

  const ordered = [...nodes].sort((a, b) => {
    const degreeA = adjacency.get(a.id)?.size ?? 0;
    const degreeB = adjacency.get(b.id)?.size ?? 0;
    if (degreeA !== degreeB) return degreeB - degreeA;
    return a.id - b.id;
  });

  const missionToWave = new Map<number, number>();

  for (const node of ordered) {
    const neighborWaves = new Set<number>();

    for (const neighbor of adjacency.get(node.id) ?? []) {
      const assigned = missionToWave.get(neighbor);
      if (assigned !== undefined) neighborWaves.add(assigned);
    }

    let wave = 1;
    while (neighborWaves.has(wave)) wave += 1;
    missionToWave.set(node.id, wave);
  }

  const wavesById = new Map<number, number[]>();
  for (const [missionId, wave] of missionToWave.entries()) {
    const current = wavesById.get(wave) ?? [];
    current.push(missionId);
    wavesById.set(wave, current);
  }

  return [...wavesById.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wave, missionIds]) => ({
      wave,
      missionIds: missionIds.sort((a, b) => a - b),
    }));
}

export async function buildDispatchPlan(
  args: BuildDispatchPlanArgs,
): Promise<DispatchPlanPayload> {
  const {
    repoPath,
    parentMissionId,
    missionIds,
    includeClaimCheck = true,
  } = args;

  const repos = await getShadowRepos(repoPath);
  const normalizedMissionIds = uniqueInts(missionIds);

  const selectedMissions =
    normalizedMissionIds.length > 0
      ? repos.missions.findByIds(normalizedMissionIds)
      : parentMissionId !== undefined
        ? repos.missions.findByParentId(parentMissionId)
        : [];

  const activeMissions = selectedMissions.filter((mission) =>
    ACTIVE_STATUSES.has(mission.status),
  );

  const nodes: MissionNode[] = activeMissions.map((mission) => {
    const files = repos.missions
      .getWorkingSet(mission.id)
      .map((item) => normalizeFilePath(repoPath, item.file_path))
      .filter(Boolean);

    return {
      id: mission.id,
      name: mission.name,
      status: mission.status,
      files: [...new Set(files)].sort(),
    };
  });

  const overlapMatrix = computeOverlapMatrix(nodes);
  const waveIds = colorIntoWaves(nodes, overlapMatrix);

  const filesInPlan = [...new Set(nodes.flatMap((node) => node.files))];
  const missionIdSet = new Set(nodes.map((node) => node.id));

  const externalClaims =
    includeClaimCheck && filesInPlan.length > 0
      ? repos.claims
          .getClaimsByFiles(filesInPlan)
          .filter((claim) => !missionIdSet.has(claim.mission_id))
          .map((claim) => ({
            filePath: claim.file_path,
            claimedByMissionId: claim.mission_id,
            claimedByMissionName: claim.mission_name,
            claimedByMissionStatus: claim.mission_status,
            claimedByMissionBranch: claim.mission_branch,
          }))
      : [];

  const missionById = new Map(
    nodes.map((node) => [
      node.id,
      {
        id: node.id,
        name: node.name,
        status: node.status,
        workingSetSize: node.files.length,
      },
    ]),
  );

  const waves: DispatchPlanWave[] = waveIds.map((wave) => ({
    waveIndex: wave.wave,
    missions: wave.missionIds
      .map((missionId) => missionById.get(missionId))
      .filter((mission): mission is DispatchPlanMission => !!mission),
  }));

  const childMissions = nodes.map((node) => ({
    id: node.id,
    name: node.name,
    status: node.status,
    fileCount: node.files.length,
  }));

  const summary = `${childMissions.length} missions in ${waves.length} waves, ${waves[0]?.missions.length ?? 0} parallelizable in wave 1`;

  return {
    ...(parentMissionId !== undefined ? { parentMissionId } : {}),
    missionIds: childMissions.map((mission) => mission.id),
    childMissions,
    waves,
    overlapMatrix,
    externalClaims,
    summary,
  };
}

export async function claimMissionWorkingSet(
  repoPath: string,
  missionId: number,
): Promise<ClaimResult> {
  const repos = await getShadowRepos(repoPath);
  const mission = repos.missions.findById(missionId);

  if (!mission) {
    throw new Error(`Mission ${missionId} not found`);
  }

  const workingSet = repos.missions
    .getWorkingSet(missionId)
    .map((item) => normalizeFilePath(repoPath, item.file_path))
    .filter(Boolean);

  const uniqueWorkingSet = [...new Set(workingSet)];
  const claimed: string[] = [];
  const newlyClaimed: string[] = [];
  const conflicts: ClaimResult["conflicts"] = [];

  const applyClaims = () => {
    for (const filePath of uniqueWorkingSet) {
      const result = repos.claims.claimFile(filePath, missionId);

      if (result.status === "claimed" || result.status === "already_claimed") {
        claimed.push(filePath);
        if (result.status === "claimed") {
          newlyClaimed.push(filePath);
        }
        continue;
      }

      conflicts.push({
        filePath,
        byMissionId: result.claim.mission_id,
        byMissionName: result.claim.mission_name,
        byMissionStatus: result.claim.mission_status,
        byMissionBranch: result.claim.mission_branch,
      });
    }

    if (conflicts.length > 0 && newlyClaimed.length > 0) {
      for (const filePath of newlyClaimed) {
        const release = repos.claims.releaseFile(filePath, missionId);
        if (!release.released && release.reason !== "not_found") {
          console.warn(
            `[parallel-dispatch] Failed to rollback claim for ${filePath} in mission ${missionId}: ${release.reason ?? "unknown"}`,
          );
        }
      }
    }
  };

  const claimsDb = repos.claims.db;
  if (claimsDb && !claimsDb.inTransaction) {
    claimsDb.exec("BEGIN EXCLUSIVE TRANSACTION");
    try {
      applyClaims();
      claimsDb.exec("COMMIT");
    } catch (error) {
      try {
        claimsDb.exec("ROLLBACK");
      } catch {
        // Ignore rollback errors and surface the original failure.
      }
      throw error;
    }
  } else {
    applyClaims();
  }

  const retainedClaims =
    conflicts.length > 0
      ? claimed.filter((filePath) => !newlyClaimed.includes(filePath))
      : claimed;

  return {
    missionId,
    workingSet: uniqueWorkingSet,
    claimed: retainedClaims,
    conflicts,
  };
}
