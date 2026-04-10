import { NextRequest, NextResponse } from "next/server";
import { getShadowMissions } from "@/lib/shadow-service";
import { buildEtag, isNotModified } from "@/lib/http-cache";

const CACHE_CONTROL = "private, max-age=2, stale-while-revalidate=10";

export async function POST(req: NextRequest) {
  try {
    const { repoPath, status } = await req.json();

    if (!repoPath) {
      return NextResponse.json(
        { error: "repoPath is required" },
        { status: 400 },
      );
    }

    const missions = getShadowMissions(repoPath);

    // Filter by status if provided (can be string or array)
    let filteredMissions = missions;
    if (status) {
      const statusArray = Array.isArray(status) ? status : [status];
      filteredMissions = missions.filter((m) => statusArray.includes(m.status));
    }

    const payload = { missions: filteredMissions };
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
    console.error("Error in /api/shadow/missions:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
