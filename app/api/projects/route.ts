import { NextRequest, NextResponse } from "next/server";
import { existsSync, statSync, readdirSync } from "fs";
import { basename, resolve } from "path";
import { homedir } from "os";

export async function POST(request: NextRequest) {
  const { path: rawPath } = await request.json();

  if (!rawPath || typeof rawPath !== "string") {
    return NextResponse.json({ error: "Path is required" }, { status: 400 });
  }

  // Expand ~ to home directory
  const path = rawPath.startsWith("~")
    ? resolve(homedir(), rawPath.slice(rawPath.startsWith("~/") ? 2 : 1))
    : rawPath;

  // Validate the path exists and is a directory
  if (!existsSync(path)) {
    return NextResponse.json({ error: "Path does not exist" }, { status: 400 });
  }

  const stat = statSync(path);
  if (!stat.isDirectory()) {
    return NextResponse.json(
      { error: "Path is not a directory" },
      { status: 400 },
    );
  }

  // Count files for initial stats
  let fileCount = 0;
  try {
    const countFiles = (dir: string, depth: number) => {
      if (depth > 5) return; // limit depth for speed
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name.startsWith(".") ||
          entry.name === "node_modules" ||
          entry.name === ".next"
        )
          continue;
        if (entry.isFile()) fileCount++;
        else if (entry.isDirectory())
          countFiles(`${dir}/${entry.name}`, depth + 1);
      }
    };
    countFiles(path, 0);
  } catch {
    // If we can't count, that's fine — we'll get real stats from indexing
  }

  return NextResponse.json({
    name: basename(path),
    path,
    fileCount,
  });
}
