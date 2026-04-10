import { getShadowDB } from "./shadow-db";
import { Mission } from "./shadow-types";

export interface ShadowStats {
  files: number;
  symbols: number;
  missions: {
    total: number;
    active: number;
    completed: number;
  };
  lastIndexed: number | null;
}

export interface TopographyLayer {
  classification: string;
  count: number;
}

export interface GravityPoint {
  file_path: string;
  intensity: number;
}

export interface ProjectState {
  stats: ShadowStats;
  activeMissions: Mission[];
  topography: TopographyLayer[];
  gravity: GravityPoint[];
}

const ACTIVE_STATUSES = new Set(["planned", "in-progress", "verifying"]);

/**
 * Single atomic query that returns everything the UI needs for a project.
 * Counts are derived from the actual mission arrays so they can never diverge.
 * Gravity reads from hologram_snapshot (liquid-shadow's computed gravity zones)
 * instead of recomputing from intent_logs.
 */
export function getShadowProjectState(repoPath: string): ProjectState | null {
  const db = getShadowDB(repoPath);
  if (!db) return null;

  try {
    const fileCount = db
      .prepare("SELECT COUNT(*) as count FROM files")
      .get() as { count: number };
    const symbolCount = db
      .prepare("SELECT COUNT(*) as count FROM exports")
      .get() as { count: number };

    const meta = db
      .prepare("SELECT value FROM index_metadata WHERE key = 'last_indexed_at'")
      .get() as { value: string } | undefined;

    const allMissions = db.prepare("SELECT * FROM missions").all() as Mission[];

    const activeMissions = allMissions.filter((m) =>
      ACTIVE_STATUSES.has(m.status),
    );
    const completedCount = allMissions.filter(
      (m) => m.status === "completed",
    ).length;

    // Topography from file classification counts
    const topography = db
      .prepare(
        "SELECT classification, COUNT(*) as count FROM files GROUP BY classification",
      )
      .all() as TopographyLayer[];

    // Gravity from hologram_snapshot (liquid-shadow's pre-computed gravity zones)
    let gravity: GravityPoint[] = [];
    try {
      const gravityRow = db
        .prepare("SELECT data FROM hologram_snapshot WHERE section = 'gravity'")
        .get() as { data: string } | undefined;

      if (gravityRow?.data) {
        const parsed = JSON.parse(gravityRow.data);
        if (Array.isArray(parsed?.hotspots)) {
          gravity = parsed.hotspots
            .filter(
              (h: { filePath?: string; gravity?: number }) =>
                h.filePath && typeof h.gravity === "number",
            )
            .map((h: { filePath: string; gravity: number }) => ({
              file_path: h.filePath,
              intensity: h.gravity,
            }))
            .slice(0, 10);
        }
      }
    } catch {
      // Fallback: intent_logs count (backwards compat for older DBs without hologram_snapshot)
      gravity = db
        .prepare(
          `SELECT file_path, COUNT(*) as intensity FROM intent_logs
           WHERE file_path IS NOT NULL GROUP BY file_path
           ORDER BY intensity DESC LIMIT 10`,
        )
        .all() as GravityPoint[];
    }

    return {
      stats: {
        files: fileCount.count,
        symbols: symbolCount.count,
        missions: {
          total: allMissions.length,
          active: activeMissions.length,
          completed: completedCount,
        },
        lastIndexed: meta ? parseInt(meta.value, 10) : null,
      },
      activeMissions,
      topography,
      gravity,
    };
  } catch (error) {
    console.error("Error fetching shadow project state:", error);
    return null;
  }
}

// Thin wrappers kept for backwards compatibility with existing routes

export function getShadowStats(repoPath: string): ShadowStats | null {
  const state = getShadowProjectState(repoPath);
  return state?.stats ?? null;
}

export function getShadowHologram(
  repoPath: string,
): { topography: unknown; gravity: unknown } | null {
  const state = getShadowProjectState(repoPath);
  if (!state) return null;
  return { topography: state.topography, gravity: state.gravity };
}

export function getShadowMissions(
  repoPath: string,
  status?: string,
): Mission[] {
  const db = getShadowDB(repoPath);
  if (!db) return [];

  try {
    let query = "SELECT * FROM missions";
    if (status) {
      query += " WHERE status = ?";
      return db.prepare(query).all(status) as Mission[];
    }
    return db.prepare(query).all() as Mission[];
  } catch (error) {
    console.error("Error fetching missions:", error);
    return [];
  }
}
