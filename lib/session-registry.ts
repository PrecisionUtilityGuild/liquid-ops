/**
 * Session Registry — persists CLI session IDs for OVERSEER, RECON, and ENGINEER.
 *
 * Stored in the same liquid-ops.db used by session-ledger.ts, so no new DB file needed.
 * Schema: overseer_sessions (id, repo_path, role, session_id, created_at, last_used_at, status)
 *
 * On every OVERSEER spawn after the first, orchestrator.ts reads getSessionId()
 * and injects --resume <id> so Claude CLI carries the full conversation natively.
 */

import { getDB } from "./ledger-db";

const RECENT_JOB_WINDOW_MS = 10 * 60 * 1000;
const STALE_JOB_PRUNE_MS = 60 * 60 * 1000;

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Persist a session ID for a (repoPath, role) pair.
 * Upserts — replaces any existing row for the same repo+role.
 */
export function saveSessionId(
  repoPath: string,
  role: string,
  sessionId: string,
): void {
  const db = getDB();
  const now = Date.now();
  db.prepare(
    `
        INSERT INTO overseer_sessions (repo_path, role, session_id, created_at, last_used_at, status)
        VALUES (?, ?, ?, ?, ?, 'active')
        ON CONFLICT(repo_path, role) DO UPDATE SET
            session_id   = excluded.session_id,
            last_used_at = excluded.last_used_at,
            status       = 'active'
    `,
  ).run(repoPath, role.toUpperCase(), sessionId, now, now);
}

export function updateSessionTokens(
  repoPath: string,
  role: string,
  tokens: number,
  window: number,
): void {
  const db = getDB();
  db.prepare(
    `
        UPDATE overseer_sessions SET total_tokens = ?, context_window = ?
        WHERE repo_path = ? AND role = ?
    `,
  ).run(tokens, window, repoPath, role.toUpperCase());
}

/**
 * Returns the stored session ID and token info for a (repoPath, role), or null if none exists.
 */
export function getSession(
  repoPath: string,
  role: string,
): { sessionId: string; totalTokens: number; contextWindow: number } | null {
  const db = getDB();
  const row = db
    .prepare(
      `
        SELECT session_id, total_tokens, context_window FROM overseer_sessions
        WHERE repo_path = ? AND role = ? AND status = 'active'
    `,
    )
    .get(repoPath, role.toUpperCase()) as
    | { session_id: string; total_tokens: number; context_window: number }
    | undefined;

  if (!row) return null;

  db.prepare(
    `
        UPDATE overseer_sessions SET last_used_at = ? WHERE repo_path = ? AND role = ?
    `,
  ).run(Date.now(), repoPath, role.toUpperCase());

  return {
    sessionId: row.session_id,
    totalTokens: row.total_tokens,
    contextWindow: row.context_window,
  };
}

/**
 * Mark a session as done (won't be returned by getSessionId anymore).
 * Call this when a unit exits cleanly or with an error to force a fresh session next run.
 */
export function markSessionDone(repoPath: string, role: string): void {
  const db = getDB();
  db.prepare(
    `
        UPDATE overseer_sessions SET status = 'done'
        WHERE repo_path = ? AND role = ?
    `,
  ).run(repoPath, role.toUpperCase());
}

// ── Job Tracking (Logical Activity) ───────────────────────────────────────────

export interface ActiveJobRecord {
  jobId: string;
  unit: string;
  repoPath: string;
  missionId?: number;
  startedAt: number;
  status?: string;
  output?: string;
  completedAt?: number;
}

/** Track a new logical job. */
export function trackJob(job: ActiveJobRecord): void {
  const db = getDB();
  db.prepare(
    `
        INSERT INTO active_jobs (job_id, unit, repo_path, mission_id, started_at, status, output, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(job_id) DO UPDATE SET
            unit = excluded.unit,
            repo_path = excluded.repo_path,
            mission_id = excluded.mission_id,
            started_at = excluded.started_at,
            status = excluded.status,
            output = excluded.output,
            completed_at = excluded.completed_at
    `,
  ).run(
    job.jobId,
    job.unit.toUpperCase(),
    job.repoPath,
    job.missionId ?? null,
    job.startedAt,
    job.status ?? "running",
    job.output ?? null,
    job.completedAt ?? null,
  );
}

/** Record completion/failure of a job. */
export function recordJobCompletion(
  jobId: string,
  status: "completed" | "failed",
  output: string,
): void {
  const db = getDB();
  db.prepare(
    `
        UPDATE active_jobs 
        SET status = ?, output = ?, completed_at = ?
        WHERE job_id = ?
    `,
  ).run(status, output, Date.now(), jobId);
}

/** Clear all tracked jobs. */
export function clearAllJobs(): void {
  const db = getDB();
  db.prepare(`DELETE FROM active_jobs`).run();
}

/** Mark any lingering running jobs as failed after a server restart. */
export function markRunningJobsAsOrphaned(
  reason = "Server restarted — job orphaned",
): void {
  const db = getDB();
  const now = Date.now();
  db.prepare(
    `
        UPDATE active_jobs
        SET status = 'failed', output = ?, completed_at = ?
        WHERE status = 'running'
    `,
  ).run(reason, now);
}

/** Prune stale completed/failed jobs older than one hour. */
export function pruneStaleJobs(): void {
  const db = getDB();
  const cutoff = Date.now() - STALE_JOB_PRUNE_MS;
  db.prepare(
    `
        DELETE FROM active_jobs
        WHERE status IN ('completed', 'failed')
          AND completed_at IS NOT NULL
          AND completed_at < ?
    `,
  ).run(cutoff);
}

/** Returns all logically active jobs from the persistent registry. */
export function getActiveJobsSnapshot(): ActiveJobRecord[] {
  const db = getDB();
  const cutoff = Date.now() - RECENT_JOB_WINDOW_MS;
  const rows = db
    .prepare(
      `
        SELECT 
            job_id as jobId, 
            unit, 
            repo_path as repoPath, 
            mission_id as missionId,
            started_at as startedAt,
            status,
            output,
            completed_at as completedAt
        FROM active_jobs 
        WHERE status = 'running'
           OR (completed_at IS NOT NULL AND completed_at > ?)
        ORDER BY started_at ASC
    `,
    )
    .all(cutoff) as ActiveJobRecord[];
  return rows;
}

/** Get status of a specific job or all jobs for a repo. */
export function getJobStatus(
  jobId?: string,
  repoPath?: string,
): ActiveJobRecord[] {
  const db = getDB();
  let sql = `
        SELECT 
            job_id as jobId, 
            unit, 
            repo_path as repoPath, 
            mission_id as missionId,
            started_at as startedAt,
            status,
            output,
            completed_at as completedAt
        FROM active_jobs
    `;
  const params: (string | number)[] = [];
  const wheres: string[] = [];

  if (jobId) {
    wheres.push(`job_id = ?`);
    params.push(jobId);
  }
  if (repoPath) {
    wheres.push(`repo_path = ?`);
    params.push(repoPath);
  }

  if (wheres.length > 0) {
    sql += ` WHERE ` + wheres.join(" AND ");
  }

  sql += ` ORDER BY started_at DESC`;

  try {
    return db.prepare(sql).all(...params) as ActiveJobRecord[];
  } catch (e) {
    console.error("getJobStatus query failed:", e);
    return [];
  }
}
