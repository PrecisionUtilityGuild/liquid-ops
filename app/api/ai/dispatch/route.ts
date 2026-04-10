import { NextRequest, NextResponse } from "next/server";
import type { AgentConfig } from "../../../../lib/orchestrator";
import { dispatchUnitBackground } from "../../../../lib/dispatch-runner";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const {
    unit,
    repoPath,
    directive,
    missionId,
    agentConfigs: clientConfigs,
  } = body;

  if (!unit || !repoPath || !directive) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  const missionIdNumber =
    typeof missionId === "number" && Number.isFinite(missionId)
      ? missionId
      : undefined;

  const { jobId } = dispatchUnitBackground({
    unit,
    repoPath,
    directive,
    missionId: missionIdNumber,
    agentConfigs: clientConfigs as AgentConfig[] | undefined,
  });

  return NextResponse.json({ jobId, missionId: missionIdNumber ?? null });
}
