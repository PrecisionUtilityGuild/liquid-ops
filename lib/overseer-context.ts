/**
 * OVERSEER context utilities.
 *
 * With session-resume architecture, OVERSEER holds full multi-turn history natively
 * via Claude CLI --resume. The only injection needed is first-contact detection
 * (so OVERSEER knows to run onboarding on a brand-new repo).
 *
 * The ledger preamble (assembleOverseerContext) has been retired — Claude natively
 * holds the conversation; there is no reconstruction overhead.
 */

import path from "path";
import { getShadowDB } from "./shadow-db";

// ── Health snapshot ───────────────────────────────────────────────────────────

export interface HealthSnapshot {
  repoName: string;
  lastSyncAge: string;
  activeMissions: number;
  isFirstContact: boolean;
}

function formatAge(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function getHealthSnapshot(repoPath: string): HealthSnapshot {
  const repoName = path.basename(repoPath);
  const db = getShadowDB(repoPath);

  if (!db) {
    return {
      repoName,
      lastSyncAge: "never",
      activeMissions: 0,
      isFirstContact: true,
    };
  }

  try {
    const meta = db
      .prepare("SELECT value FROM index_metadata WHERE key = 'last_indexed_at'")
      .get() as { value: string } | undefined;

    const lastSyncAge = meta
      ? formatAge(Date.now() - parseInt(meta.value, 10))
      : "never";

    const isFirstContact = !meta;

    const missionRow = db
      .prepare(
        "SELECT COUNT(*) as count FROM missions WHERE status IN ('in-progress', 'planned', 'verifying')",
      )
      .get() as { count: number };

    return {
      repoName,
      lastSyncAge,
      activeMissions: missionRow.count || 0,
      isFirstContact,
    };
  } catch {
    return {
      repoName,
      lastSyncAge: "unknown",
      activeMissions: 0,
      isFirstContact: false,
    };
  }
}

/**
 * Returns a first-contact directive string if this is the first time OVERSEER
 * has been invoked on this repo, or empty string otherwise.
 *
 * On resume sessions, OVERSEER already has full history — no reconstruction needed.
 * On first contact, inject the onboarding directive as before.
 */
export function assembleOverseerContext(repoPath: string): string {
  const snap = getHealthSnapshot(repoPath);

  if (snap.isFirstContact) {
    return [
      "## First contact",
      `This is the first time you are working with this repository (${snap.repoName}).`,
      "Run mcp__liquid-shadow__shadow_recon_onboard before doing anything else.",
      "After onboarding completes, proceed with the user's request.",
    ].join("\n");
  }

  // On known repos, return empty — session resume carries full context natively.
  return "";
}
