import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import os from "os";

let _db: Database.Database | null = null;

function getLedgerDBPath(): string {
  const dbDir = path.join(os.homedir(), ".mcp-liquid-shadow", "dbs");
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return path.join(dbDir, "liquid-ops.db");
}

export function getDB(): Database.Database {
  if (_db && _db.open) return _db;
  _db = new Database(getLedgerDBPath());
  _db.pragma("journal_mode = WAL");
  _db.pragma("busy_timeout = 5000");
  initSchema(_db);
  return _db;
}

function initSchema(db: Database.Database) {
  db.exec(`
        CREATE TABLE IF NOT EXISTS overseer_sessions (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            repo_path   TEXT NOT NULL,
            role        TEXT NOT NULL,
            session_id  TEXT NOT NULL,
            created_at  INTEGER NOT NULL,
            last_used_at INTEGER NOT NULL,
            status      TEXT NOT NULL DEFAULT 'active',
            total_tokens INTEGER DEFAULT 0,
            context_window INTEGER DEFAULT 200000
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_repo_role
            ON overseer_sessions(repo_path, role);

        CREATE TABLE IF NOT EXISTS active_jobs (
            job_id      TEXT PRIMARY KEY,
            unit        TEXT NOT NULL,
            repo_path   TEXT NOT NULL,
            mission_id  INTEGER,
            started_at  INTEGER NOT NULL,
            status      TEXT NOT NULL DEFAULT 'running',
            output      TEXT,
            completed_at INTEGER
        );
    `);

  interface TableInfo {
    name: string;
    type: string;
    notnull: number;
    dflt_value: unknown;
    pk: number;
  }
  const columns = db
    .prepare("PRAGMA table_info(overseer_sessions)")
    .all() as TableInfo[];
  const hasTokens = columns.some((c) => c.name === "total_tokens");
  const hasWindow = columns.some((c) => c.name === "context_window");

  if (!hasTokens) {
    try {
      db.exec(
        "ALTER TABLE overseer_sessions ADD COLUMN total_tokens INTEGER DEFAULT 0",
      );
    } catch {
      /* ignore */
    }
  }
  if (!hasWindow) {
    try {
      db.exec(
        "ALTER TABLE overseer_sessions ADD COLUMN context_window INTEGER DEFAULT 200000",
      );
    } catch {
      /* ignore */
    }
  }

  // Migration: Add status, output, completed_at to active_jobs if they don't exist
  const jobColumns = db
    .prepare("PRAGMA table_info(active_jobs)")
    .all() as TableInfo[];
  const hasStatus = jobColumns.some((c) => c.name === "status");
  const hasOutput = jobColumns.some((c) => c.name === "output");
  const hasCompletedAt = jobColumns.some((c) => c.name === "completed_at");
  const hasMissionId = jobColumns.some((c) => c.name === "mission_id");

  if (!hasMissionId) {
    try {
      db.exec("ALTER TABLE active_jobs ADD COLUMN mission_id INTEGER");
    } catch {
      /* ignore */
    }
  }

  if (!hasStatus) {
    try {
      db.exec(
        "ALTER TABLE active_jobs ADD COLUMN status TEXT NOT NULL DEFAULT 'running'",
      );
    } catch {
      /* ignore */
    }
  }
  if (!hasOutput) {
    try {
      db.exec("ALTER TABLE active_jobs ADD COLUMN output TEXT");
    } catch {
      /* ignore */
    }
  }
  if (!hasCompletedAt) {
    try {
      db.exec("ALTER TABLE active_jobs ADD COLUMN completed_at INTEGER");
    } catch {
      /* ignore */
    }
  }
}
