import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import os from "os";

// Cache for database connections to avoid reopening
const dbCache = new Map<string, Database.Database>();

/**
 * Get the global path for the Shadow DB for a given repository.
 * Replicated from ts-repo-prep/src/data/connection.ts
 */
function getGlobalDBPath(repoPath: string): string {
  // Phase 1: Unified Repository DB (Liquid Brain)
  // We no longer scope DBs by branch. Intelligence persists across checkouts.
  const homeDir = os.homedir();
  const appDir = path.join(homeDir, ".mcp-liquid-shadow");
  const dbDir = path.join(appDir, "dbs");

  if (!fs.existsSync(dbDir)) {
    // In read-only mode, we probably shouldn't be creating directories,
    // but for path resolution consistency we'll keep the logic same as source.
    // However, if the directory doesn't exist, the DB won't exist either.
  }

  // Generate unique, stable ID for this repo
  const repoHash = crypto
    .createHash("sha256")
    .update(repoPath)
    .digest("hex")
    .substring(0, 12);
  // Keep the folder name part for readability, but sanitize it
  const safeName = path.basename(repoPath).replace(/[^a-zA-Z0-9-_]/g, "_");

  // Standardized filename without branch suffix
  const filename = `${safeName}_${repoHash}.db`;

  return path.join(dbDir, filename);
}

/**
 * Get a read-only database connection for the given repository.
 * Returns null if the database does not exist.
 */
export function getShadowDB(repoPath: string): Database.Database | null {
  const dbPath = getGlobalDBPath(repoPath);

  if (!fs.existsSync(dbPath)) {
    return null;
  }

  if (dbCache.has(dbPath)) {
    const cachedDb = dbCache.get(dbPath)!;
    if (cachedDb.open) {
      return cachedDb;
    }
    dbCache.delete(dbPath);
  }

  try {
    // Open in read-only mode
    const db = new Database(dbPath, { readonly: true });

    // WAL mode is persistent, but good to set busy_timeout just in case
    db.pragma("busy_timeout = 5000");

    dbCache.set(dbPath, db);
    return db;
  } catch (error) {
    console.error(`Failed to open Shadow DB at ${dbPath}:`, error);
    return null;
  }
}
