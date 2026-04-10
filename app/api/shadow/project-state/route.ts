import { NextRequest, NextResponse } from "next/server";
import {
  getShadowProjectState,
  type ProjectState,
} from "@/lib/shadow-service";
import { buildEtag, isNotModified } from "@/lib/http-cache";

const CACHE_CONTROL = "private, max-age=1, stale-while-revalidate=4";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Batch mode: { repoPaths: string[] }
    // Single mode: { repoPath: string }
    const repoPaths: string[] = body.repoPaths
      ? body.repoPaths
      : body.repoPath
        ? [body.repoPath]
        : [];

    if (repoPaths.length === 0 || !repoPaths.every((p: unknown) => typeof p === "string")) {
      return NextResponse.json(
        { error: "repoPath or repoPaths[] is required" },
        { status: 400 },
      );
    }

    const results: Record<string, ProjectState | null> = {};
    for (const rp of repoPaths) {
      results[rp] = getShadowProjectState(rp);
    }

    const payload = { results };
    const etag = buildEtag(payload);

    if (isNotModified(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": CACHE_CONTROL },
      });
    }

    return NextResponse.json(payload, {
      headers: { ETag: etag, "Cache-Control": CACHE_CONTROL },
    });
  } catch (error) {
    console.error("Error in /api/shadow/project-state:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
