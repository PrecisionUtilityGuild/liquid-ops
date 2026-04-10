export interface FileEntity {
  path: string;
  mtime: number;
  last_scanned_at: number;
  classification: string | null;
  summary: string | null;
  embedding: string | null;
  content_hash: string | null;
}

export interface ExportEntity {
  id: number;
  file_path: string;
  name: string;
  kind: string;
  signature: string;
  doc: string;
  start_line: number;
  end_line: number;
  classification: string;
  capabilities: string; // JSON string
  parent_id: number | null;
  embedding: string | null;
}

export interface ImportEntity {
  id: number;
  file_path: string;
  module_specifier: string;
  imported_symbols: string;
  resolved_path: string;
}

export interface Mission {
  id: number;
  name: string;
  goal: string;
  status:
    | "planned"
    | "in-progress"
    | "verifying"
    | "completed"
    | "failed"
    | "skipped"
    | "suspended";
  strategy_graph: string | null;
  git_branch: string | null;
  commit_sha: string | null;
  parent_id: number | null;
  verification_context: string | null;
  outcome_contract: string | null;
  created_at: number;
  updated_at: number;
}

export interface IntentLog {
  id: number;
  mission_id: number | null;
  symbol_id: number | null;
  file_path: string | null;
  type: string;
  content: string;
  confidence: number;
  symbol_name: string | null;
  signature: string | null;
  commit_sha: string | null;
  is_crystallized: number;
  crystal_id: number | null;
  embedding: string | null;
  created_at: number;
}

export interface WorkingSetRow {
  file_path: string;
  mission_id: number;
  type: string;
}

export interface Hotspot {
  symbol: string;
  inDegree: number;
  outDegree: number;
  gravity: number;
  filePath?: string;
}

export interface HologramSummary {
  topography?: {
    pattern?: string;
  };
  gravity?: { hotspots?: Hotspot[] };
}

export interface BriefingPayload {
  counts?: {
    total: number;
    active?: number;
    completed?: number;
    "in-progress"?: number;
  };
  briefing?: {
    counts?: {
      total: number;
      active?: number;
      completed?: number;
      "in-progress"?: number;
    };
    next_work_candidates?: Mission[];
  };
  next_work_candidates?: Mission[];
  hologram?: HologramSummary;
  topography?: {
    layerDistribution?: Record<string, { count: number; percentage: number }>;
    pattern?: string;
    insights?: string[];
  };
  layerDistribution?: Record<string, { count: number; percentage: number }>;
  pattern?: string;
  insights?: string[];
}

export type TopographyPayload = BriefingPayload;

export interface ImpactPayload {
  symbolName?: string;
  impact?: {
    usageCount: number;
    blastRadius: number;
    riskScore: number;
  };
}

export interface MissionUpdatePayload {
  missionId: number;
  status: string;
  updates?: Array<{ stepId: string; status: string }>;
}

export interface ScoutPayload {
  violations?: Array<{
    severity: string;
    message?: string;
    description?: string;
  }>;
  patternViolations?: Array<{
    severity: string;
    message?: string;
    description?: string;
  }>;
  anomalies?: Array<{ symbol?: string; description?: string }>;
  gravityAnomalies?: Array<{ symbol?: string; description?: string }>;
  drifts?: Array<{ message?: string; description?: string }>;
  architecturalDrifts?: Array<{ message?: string; description?: string }>;
}

export interface AARPayload {
  briefing?: { next_work_candidates?: Mission[] };
  next_work_candidates?: Mission[];
}

export interface JobCompletePayload {
  status: string;
  jobId?: string;
  output?: string;
  handoff?: {
    required: boolean;
    written: boolean;
    unit: string;
    missionId?: number;
    calls: number;
  };
}
