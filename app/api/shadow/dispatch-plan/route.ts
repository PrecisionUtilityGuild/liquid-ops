import { NextRequest, NextResponse } from "next/server";
import { buildDispatchPlan } from "@/lib/parallel-dispatch";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const repoPath = body?.repoPath;

    if (!repoPath || typeof repoPath !== "string") {
      return NextResponse.json(
        { error: "repoPath is required" },
        { status: 400 },
      );
    }

    const parentMissionId =
      typeof body?.parentMissionId === "number"
        ? body.parentMissionId
        : typeof body?.missionId === "number"
          ? body.missionId
          : undefined;

    const missionIds = Array.isArray(body?.missionIds)
      ? body.missionIds.filter((id: unknown) => typeof id === "number")
      : undefined;

    const includeClaimCheck =
      typeof body?.includeClaimCheck === "boolean"
        ? body.includeClaimCheck
        : true;

    const payload = await buildDispatchPlan({
      repoPath,
      parentMissionId,
      missionIds,
      includeClaimCheck,
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Error in /api/shadow/dispatch-plan:", error);
    return NextResponse.json(
      { error: "Failed to build dispatch plan" },
      { status: 500 },
    );
  }
}
