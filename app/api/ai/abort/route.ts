import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { AgentOrchestrator } from "../../../../lib/orchestrator";

type ErrorEnvelope = { error: string; code: string; detail?: string };

function jsonError(
  status: number,
  error: string,
  code: string,
  detail?: string,
) {
  const payload: ErrorEnvelope = detail
    ? { error, code, detail }
    : { error, code };
  return NextResponse.json(payload, { status });
}

export async function POST(req: NextRequest) {
  try {
    const { sessionId } = await req.json();
    if (!sessionId) return jsonError(400, "Missing sessionId", "BAD_REQUEST");

    const proc = AgentOrchestrator.getInstance().getProcess(sessionId);
    if (!proc) return NextResponse.json({ ok: false, reason: "not_found" });

    await proc.kill();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown error";
    return jsonError(500, "Failed to abort session", "ABORT_FAILED", detail);
  }
}
