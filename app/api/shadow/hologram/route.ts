import { NextRequest, NextResponse } from "next/server";
import { getShadowHologram } from "@/lib/shadow-service";
import { buildEtag, isNotModified } from "@/lib/http-cache";

const CACHE_CONTROL = "private, max-age=3, stale-while-revalidate=12";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { repoPath } = body;

    if (!repoPath || typeof repoPath !== "string") {
      return NextResponse.json(
        { error: "repoPath is required" },
        { status: 400 },
      );
    }

    const hologram = getShadowHologram(repoPath);

    if (!hologram) {
      return NextResponse.json(
        { error: "Failed to fetch hologram. Project might not be indexed." },
        { status: 404 },
      );
    }

    const etag = buildEtag(hologram);
    if (isNotModified(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": CACHE_CONTROL,
        },
      });
    }

    return NextResponse.json(hologram, {
      headers: {
        ETag: etag,
        "Cache-Control": CACHE_CONTROL,
      },
    });
  } catch (error) {
    console.error("Error in /api/shadow/hologram:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
