import { NextRequest, NextResponse } from "next/server";
import { dispatchUnitBackground } from "@/lib/dispatch-runner";
import {
  buildDispatchPlan,
  claimMissionWorkingSet,
} from "@/lib/parallel-dispatch";
import type { AgentConfig } from "@/lib/orchestrator";

interface WaveMissionInput {
  missionId: number;
  directive?: string;
}

interface DispatchWaveRequest {
  repoPath?: string;
  missions?: WaveMissionInput[];
  parentMissionId?: number;
  missionIds?: number[];
  wave?: number;
  agentConfigs?: AgentConfig[];
}

function normalizeMissionInputs(input: unknown): WaveMissionInput[] {
  if (!Array.isArray(input)) return [];

  const seenMissionIds = new Set<number>();
  const missions: WaveMissionInput[] = [];

  for (const item of input) {
    if (!item || typeof item !== "object") continue;

    const missionIdValue = (item as { missionId?: unknown }).missionId;
    if (
      typeof missionIdValue !== "number" ||
      !Number.isInteger(missionIdValue) ||
      missionIdValue <= 0
    ) {
      continue;
    }
    const missionId = missionIdValue;
    if (seenMissionIds.has(missionId)) continue;

    seenMissionIds.add(missionId);

    const directiveCandidate = (item as { directive?: unknown }).directive;
    const directive =
      typeof directiveCandidate === "string" &&
      directiveCandidate.trim().length > 0
        ? directiveCandidate.trim()
        : undefined;

    missions.push({
      missionId,
      directive,
    });
  }

  return missions;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as DispatchWaveRequest;
    const repoPath = body?.repoPath;

    if (typeof repoPath !== "string" || repoPath.length === 0) {
      return NextResponse.json(
        { error: "repoPath is required" },
        { status: 400 },
      );
    }

    const missionInputProvided = Array.isArray(body.missions);
    let missions = normalizeMissionInputs(body.missions);

    const requestedWave =
      body.wave === undefined
        ? undefined
        : Number.isInteger(body.wave) && body.wave > 0
          ? body.wave
          : null;

    if (body.wave !== undefined && requestedWave === null) {
      return NextResponse.json(
        { error: "wave must be a positive integer" },
        { status: 400 },
      );
    }

    if (missionInputProvided && missions.length === 0) {
      return NextResponse.json(
        {
          error:
            "missions must include at least one valid missionId (positive integer)",
        },
        { status: 400 },
      );
    }

    if (missions.length === 0) {
      const plan = await buildDispatchPlan({
        repoPath,
        parentMissionId: body.parentMissionId,
        missionIds: body.missionIds,
        includeClaimCheck: true,
      });

      const selectedWave =
        typeof requestedWave === "number"
          ? plan.waves.find((wave) => wave.waveIndex === requestedWave)
          : plan.waves[0];

      if (!selectedWave) {
        return NextResponse.json(
          { error: "No dispatchable wave found for given input", plan },
          { status: 404 },
        );
      }

      missions = selectedWave.missions.map((mission) => ({
        missionId: mission.id,
      }));
    }

    const waveResults: Array<{
      missionId: number;
      jobId?: string;
      status: "dispatched" | "blocked";
      claimedCount?: number;
      workingSetCount?: number;
      conflicts?: Array<{
        filePath: string;
        byMissionId: number;
        byMissionName: string | null;
        byMissionStatus: string | null;
        byMissionBranch: string | null;
      }>;
      reason?: string;
    }> = [];

    const results = await Promise.all(
      missions.map(async (mission) => {
        const missionId = mission.missionId;
        const claimResult = await claimMissionWorkingSet(repoPath, missionId);

        if (claimResult.conflicts.length > 0) {
          return {
            missionId,
            status: "blocked" as const,
            claimedCount: claimResult.claimed.length,
            workingSetCount: claimResult.workingSet.length,
            conflicts: claimResult.conflicts,
            reason: "claim_conflict",
          };
        }

        const directive =
          mission.directive && mission.directive.trim().length > 0
            ? mission.directive
            : `Complete mission ${missionId} end-to-end using /continue, run tests, and close the mission when done.`;

        const { jobId } = dispatchUnitBackground({
          unit: "ENGINEER",
          repoPath,
          directive,
          missionId,
          agentConfigs: body.agentConfigs,
        });

        return {
          missionId,
          jobId,
          status: "dispatched" as const,
          claimedCount: claimResult.claimed.length,
          workingSetCount: claimResult.workingSet.length,
        };
      }),
    );

    waveResults.push(...results);

    return NextResponse.json({
      wave: waveResults,
      dispatchedCount: waveResults.filter((item) => item.status === "dispatched")
        .length,
      blockedCount: waveResults.filter((item) => item.status === "blocked")
        .length,
    });
  } catch (error) {
    console.error("Error in /api/ai/dispatch-wave:", error);
    return NextResponse.json(
      { error: "Failed to dispatch wave" },
      { status: 500 },
    );
  }
}
