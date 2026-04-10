"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useChatStore } from "@/store/chat-store";
import { useGameStore } from "@/store/game-store";
import { usePerfStore } from "@/store/perf-store";
import { useProjectStore, type RegisteredProject } from "@/store/project-store";

let cachedProjectsRef: RegisteredProject[] | null = null;
let cachedProjectMap: Map<string, RegisteredProject> = new Map();

function getProjectMap(
  projects: RegisteredProject[],
): Map<string, RegisteredProject> {
  if (projects !== cachedProjectsRef) {
    cachedProjectsRef = projects;
    cachedProjectMap = new Map(
      projects.map((project) => [project.id, project]),
    );
  }
  return cachedProjectMap;
}

function getProjectIdFromEntityId(entityId?: string | null): string | null {
  if (!entityId) return null;
  const separator = entityId.indexOf(":");
  return separator === -1 ? entityId : entityId.slice(0, separator);
}

export function useActiveProjectId(): string | null {
  const selectedProjectId = useGameStore(
    (state) => state.selectedEntity?.details?.projectId as string | undefined,
  );
  const hasSingleProject = useProjectStore(
    (state) => state.projects.length === 1,
  );
  const onlyProjectId = useProjectStore((state) => state.projects[0]?.id);

  if (selectedProjectId) return selectedProjectId;
  if (hasSingleProject) return onlyProjectId ?? null;
  return null;
}

export function useProjectById(
  projectId?: string | null,
): RegisteredProject | null {
  return useProjectStore((state) => {
    if (!projectId) return null;
    return getProjectMap(state.projects).get(projectId) ?? null;
  });
}

export function useProjectByEntity(
  entityId?: string | null,
): RegisteredProject | null {
  const projectId = getProjectIdFromEntityId(entityId);
  return useProjectById(projectId);
}

export function useActiveProject(): RegisteredProject | null {
  const activeProjectId = useActiveProjectId();
  return useProjectById(activeProjectId);
}

export function useChatSession(projectId?: string | null) {
  const sessionProjectId = projectId ?? "default";
  return useChatStore((state) => state.getSession(sessionProjectId));
}

export function usePerfTier() {
  return usePerfStore((state) => state.qualityTier);
}

export function useProjectActions() {
  return useProjectStore(
    useShallow((state) => ({
      addProject: state.addProject,
      removeProject: state.removeProject,
      updateProjectStats: state.updateProjectStats,
      updateShadowData: state.updateShadowData,
      markIndexed: state.markIndexed,
      setInitialized: state.setInitialized,
      resetInitialized: state.resetInitialized,
      refreshShadowStatus: state.refreshShadowStatus,
      refreshMissionsOnly: state.refreshMissionsOnly,
      refreshProjectByPath: state.refreshProjectByPath,
      setAutoPilot: state.setAutoPilot,
      updateAgentConfig: state.updateAgentConfig,
    })),
  );
}

export function useGameActions() {
  return useGameStore(
    useShallow((state) => ({
      selectEntity: state.selectEntity,
      deselectEntity: state.deselectEntity,
      setAllUnitsStandby: state.setAllUnitsStandby,
      setUnitJobActive: state.setUnitJobActive,
    })),
  );
}

export function usePerfActions() {
  return usePerfStore(
    useShallow((state) => ({
      setQualityTier: state.setQualityTier,
      updateTelemetry: state.updateTelemetry,
    })),
  );
}

export function useSelectedEntity() {
  return useGameStore((state) => state.selectedEntity);
}

export function useAnyUnitActive() {
  return useGameStore((state) =>
    Object.values(state.unitJobs).some((jobs) => jobs.size > 0),
  );
}

export function useProjects() {
  return useProjectStore((state) => state.projects);
}

export function useProjectCount() {
  return useProjectStore((state) => state.projects.length);
}

export function useProjectStoreInitialized() {
  return useProjectStore((state) => state.initialized);
}

export function useHasShadowProject() {
  return useProjectStore((state) =>
    state.projects.some((project) => !!project.shadow),
  );
}

export function useOpsRefreshActions() {
  const { refreshShadowStatus, refreshMissionsOnly } = useProjectActions();

  return useMemo(
    () => ({
      refreshShadowStatus,
      refreshMissionsOnly,
    }),
    [refreshMissionsOnly, refreshShadowStatus],
  );
}
