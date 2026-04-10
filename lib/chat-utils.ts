// Shared types, constants, and helpers for the AI chat system
import type { UnitId } from "../store/game-store";

export type AgentStatus = "standby" | "active" | "offline";
export type PersonaId = UnitId;

export interface Agent {
  callsign: string;
  role: string;
  persona: PersonaId;
}

export const AGENTS: Agent[] = [
  { callsign: "Overseer", role: "Command", persona: "OVERSEER" },
  { callsign: "Recon", role: "Intelligence", persona: "RECON" },
  { callsign: "Engineer", role: "Execution", persona: "ENGINEER" },
  { callsign: "Analyst", role: "Verification", persona: "ANALYST" },
];

// Map MCP tool names → which unit lights up
const TOOL_UNIT_MAP: Record<string, UnitId> = {
  // RECON — indexing, searching, inspecting, topology
  shadow_recon_onboard: "RECON",
  shadow_recon_hologram: "RECON",
  shadow_recon_topography: "RECON",
  shadow_recon_scout: "RECON",
  shadow_recon_tree: "RECON",
  shadow_search_symbol: "RECON",
  shadow_search_concept: "RECON",
  shadow_search_path: "RECON",
  shadow_search_config: "RECON",
  shadow_inspect_file: "RECON",
  shadow_inspect_symbol: "RECON",
  shadow_sync_index: "RECON",
  shadow_sync_trace: "RECON",
  shadow_sync_repair: "RECON",

  // ENGINEER — impact, deps, flow, debt + liquid-ops engineer tool
  shadow_analyze_impact: "ENGINEER",
  shadow_analyze_deps: "ENGINEER",
  shadow_analyze_flow: "ENGINEER",
  shadow_analyze_debt: "ENGINEER",
  shadow_env_hooks: "ENGINEER",
  shadow_env_diagnose: "ENGINEER",
  engineer: "ENGINEER",

  // OVERSEER — missions, ops, narrative + liquid-ops recon tool
  shadow_ops_plan: "OVERSEER",
  shadow_ops_track: "OVERSEER",
  shadow_ops_briefing: "OVERSEER",
  shadow_ops_log: "OVERSEER",
  shadow_ops_synthesize: "OVERSEER",
  shadow_ops_chronicle: "OVERSEER",
  shadow_ops_context: "OVERSEER",
  shadow_ops_health: "OVERSEER",
  shadow_ops_graph: "OVERSEER",
  shadow_ops_crystallize: "OVERSEER",
  shadow_ops_handoff_read: "OVERSEER",
  shadow_workspace_list: "OVERSEER",
  shadow_workspace_link: "OVERSEER",
  shadow_workspace_fuse: "OVERSEER",
  recon: "RECON",
  analyst: "ANALYST",
};

/** Given a tool name, return which unit should light up */
export function getUnitForTool(toolName: string): UnitId | null {
  const stripped = toolName.replace(/^mcp__[a-zA-Z0-9_\-]+__/, "");
  return TOOL_UNIT_MAP[stripped] ?? null;
}

/** Human-readable labels for tool calls shown in chat */
export const TOOL_LABELS: Record<string, string> = {
  shadow_recon_onboard: "Indexing repository\u2026",
  shadow_recon_hologram: "Reading hologram\u2026",
  shadow_recon_topography: "Mapping layers\u2026",
  shadow_recon_scout: "Scouting architecture\u2026",
  shadow_recon_tree: "Building file tree\u2026",
  shadow_search_symbol: "Searching symbols\u2026",
  shadow_search_concept: "Semantic search\u2026",
  shadow_search_path: "Searching paths\u2026",
  shadow_search_config: "Scanning config\u2026",
  shadow_inspect_file: "Inspecting file\u2026",
  shadow_inspect_symbol: "Inspecting symbol\u2026",
  shadow_analyze_impact: "Analyzing blast radius\u2026",
  shadow_analyze_deps: "Tracing dependencies\u2026",
  shadow_analyze_flow: "Tracing call flow\u2026",
  shadow_analyze_debt: "Detecting dead code\u2026",
  shadow_ops_plan: "Creating mission\u2026",
  shadow_ops_track: "Updating mission\u2026",
  shadow_ops_briefing: "Loading briefing\u2026",
  shadow_ops_log: "Logging intent\u2026",
  shadow_ops_chronicle: "Reading chronicle\u2026",
  shadow_ops_context: "Loading context\u2026",
  shadow_ops_graph: "Generating graph\u2026",
  shadow_ops_crystallize: "Crystallizing logs\u2026",
  shadow_ops_synthesize: "Synthesizing ADR\u2026",
  shadow_ops_handoff: "Writing handoff\u2026",
  shadow_ops_handoff_read: "Reading handoff\u2026",
  shadow_sync_index: "Syncing index\u2026",
  shadow_sync_trace: "Full sync\u2026",
  shadow_sync_repair: "Repairing links\u2026",
  recon: "Dispatching RECON\u2026",
  engineer: "Dispatching ENGINEER\u2026",
  analyst: "Dispatching ANALYST\u2026",
};

/** Get label, stripping MCP prefixes */
export function getLabelForTool(toolName: string): string {
  const stripped = toolName.replace(/^mcp__[a-zA-Z0-9_\-]+__/, "");
  return TOOL_LABELS[stripped] ?? `${stripped}\u2026`;
}
