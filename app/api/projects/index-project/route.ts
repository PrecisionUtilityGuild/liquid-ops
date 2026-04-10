import { NextRequest, NextResponse } from "next/server";
import { existsSync, readdirSync } from "fs";
import { resolve } from "path";
import { homedir } from "os";

export async function POST(request: NextRequest) {
  const { path: rawPath } = await request.json();
  const path = rawPath?.startsWith("~")
    ? resolve(homedir(), rawPath.slice(rawPath.startsWith("~/") ? 2 : 1))
    : rawPath;

  if (!path || !existsSync(path)) {
    return NextResponse.json(
      { error: "Invalid project path" },
      { status: 400 },
    );
  }

  // Count files and estimate symbols for initial stats
  let fileCount = 0;
  let codeFileCount = 0;
  const codeExtensions = new Set([
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".py",
    ".rs",
    ".go",
    ".java",
    ".rb",
    ".php",
    ".swift",
    ".kt",
    ".c",
    ".cpp",
    ".h",
    ".vue",
    ".svelte",
  ]);

  try {
    const walk = (dir: string, depth: number) => {
      if (depth > 8) return;
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name.startsWith(".") ||
          entry.name === "node_modules" ||
          entry.name === ".next" ||
          entry.name === "dist" ||
          entry.name === "build"
        )
          continue;
        const fullPath = `${dir}/${entry.name}`;
        if (entry.isFile()) {
          fileCount++;
          const ext = entry.name.substring(entry.name.lastIndexOf("."));
          if (codeExtensions.has(ext)) codeFileCount++;
        } else if (entry.isDirectory()) {
          walk(fullPath, depth + 1);
        }
      }
    };
    walk(path, 0);
  } catch {
    // partial count is fine
  }

  // Rough symbol estimate: ~15 symbols per code file on average
  const estimatedSymbols = codeFileCount * 15;

  return NextResponse.json({
    files: fileCount,
    symbols: estimatedSymbols,
    codeFiles: codeFileCount,
    indexed: true,
  });
}
