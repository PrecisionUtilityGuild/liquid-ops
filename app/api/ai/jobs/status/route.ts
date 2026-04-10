import { NextRequest, NextResponse } from "next/server";
import { getJobStatus } from "../../../../../lib/session-registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId") || undefined;
  const repoPath = searchParams.get("repoPath") || undefined;

  const jobs = getJobStatus(jobId, repoPath);

  return NextResponse.json({
    jobs: jobs.map((j) => ({
      ...j,
      // Ensure output is included for the agent to read
      output: j.output || "No output yet.",
    })),
    ts: Date.now(),
  });
}
