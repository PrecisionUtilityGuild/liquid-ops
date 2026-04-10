import type { Mission } from "../../../lib/shadow-types";
import type {
  AgentConfig,
  GravityPoint,
  RegisteredProject,
  TopographyLayer,
} from "../../../store/project-store";

export type SidePanelTab = "INTEL" | "OPS" | "UNIT";

export type SidePanelEntityType = "MOTHERBASE" | "SATELLITE" | "UNIT";

export interface SidePanelEntityDetails {
  projectId?: string;
  path?: string;
  projectName?: string;
  codename?: string;
  Type?: string;
}

export interface SidePanelEntity {
  id: string;
  type: SidePanelEntityType;
  label: string;
  status: string;
  details?: SidePanelEntityDetails;
}

export interface MissionRowProps {
  mission: Mission;
  isOpen?: boolean;
  onOpen?: (mission: Mission) => void;
}

export interface UnitCalibratorProps {
  activeProject: RegisteredProject;
}

export interface IntelTabProps {
  projects: RegisteredProject[];
  selectedEntity: SidePanelEntity | null;
  onSelectMotherbase: (project: RegisteredProject) => void;
}

export interface OpsTabProps {
  selectedEntity: SidePanelEntity | null;
  activeProject: RegisteredProject | null;
  onDeselectEntity: () => void;
  isRefreshing: boolean;
  refreshPaused: boolean;
  refreshError: string | null;
  lastRefreshAt: number | null;
  canAbort: boolean;
  onRefreshMissions: () => Promise<void> | void;
  onRefreshFull: () => Promise<void> | void;
  onToggleRefreshPaused: () => void;
  onAbortActive: () => Promise<void> | void;
}

export interface UnitTabProps {
  activeProject: RegisteredProject | null;
}

export type SidePanelMission = Mission;
export type ProjectTopographyLayer = TopographyLayer;
export type ProjectGravityHotspot = GravityPoint;
export type ProjectAgentConfig = AgentConfig;
