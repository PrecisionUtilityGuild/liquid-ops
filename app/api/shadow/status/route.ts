import { NextRequest, NextResponse } from "next/server";
import { getShadowStats } from "@/lib/shadow-service";
import { ShadowStats } from "@/lib/shadow-service";
import { buildEtag, isNotModified } from "@/lib/http-cache";

const CACHE_CONTROL = "private, max-age=2, stale-while-revalidate=8";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { repoPaths } = body;

    if (!Array.isArray(repoPaths)) {
      return NextResponse.json(
        { error: "repoPaths must be an array" },
        { status: 400 },
      );
    }

    const results: Record<string, ShadowStats | null> = {};

    for (const repoPath of repoPaths) {
      if (typeof repoPath === "string") {
        const stats = getShadowStats(repoPath);
        results[repoPath] = stats;
      }
    }
    const payload = { results };
    const etag = buildEtag(payload);
    if (isNotModified(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": CACHE_CONTROL,
        },
      });
    }

    return NextResponse.json(payload, {
      headers: {
        ETag: etag,
        "Cache-Control": CACHE_CONTROL,
      },
    });
  } catch (error) {
    console.error("Error in /api/shadow/status:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
