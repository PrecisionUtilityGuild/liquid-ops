"use client";

import { useState, useCallback, useEffect } from "react";
import { X, ChevronDown, ChevronUp } from "lucide-react";
import { useReconStore, type ReconReport } from "../../store/recon-store";
import { useChatStore } from "../../store/chat-store";
import { renderMarkdown } from "./chat-ui-parts";
import { useShallow } from "zustand/react/shallow";
import { DispatchPlanCard } from "./DispatchPlanCard";

export function ReconReportPanel() {
  const reports = useReconStore(
    useShallow((s) => s.reports.filter((r) => !r.dismissed)),
  );

  if (reports.length === 0) return null;

  return (
    <div className="fixed top-[52px] left-4 z-50 flex flex-col gap-3 w-[420px] max-h-[calc(100vh-72px)] overflow-y-auto pb-4">
      {reports.map((report) => (
        <ReconCard key={report.id} report={report} />
      ))}
    </div>
  );
}

function ReconCard({ report }: { report: ReconReport }) {
  const dismissReport = useReconStore((s) => s.dismissReport);
  const setLaunchAll = useReconStore((s) => s.setLaunchAll);
  const markWaveDispatchResults = useReconStore((s) => s.markWaveDispatchResults);
  const [collapsed, setCollapsed] = useState(false);
  const [dispatching, setDispatching] = useState(false);

  const isStreaming = useChatStore(
    (s) => s.sessions[report.projectId]?.status === "streaming",
  );
  const hasPending = useChatStore((s) => !!s.pendingSends[report.projectId]);
  const enqueueSend = useChatStore((s) => s.enqueueSend);

  const repoName = report.repoPath.split("/").pop() ?? report.repoPath;
  const disabled = isStreaming || hasPending;

  const launchWave = useCallback(
    async (waveIndex: number, launchAll: boolean) => {
      if (disabled || dispatching || !report.dispatchPlan) return;
      const wave = report.dispatchPlan.waves.find((w) => w.waveIndex === waveIndex);
      if (!wave) return;

      const pendingMissions = wave.missions.filter(
        (mission) => mission.status === "pending",
      );
      if (pendingMissions.length === 0) return;

      setDispatching(true);
      if (launchAll) {
        setLaunchAll(report.id, true);
      }

      try {
        const res = await fetch("/api/ai/dispatch-wave", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repoPath: report.repoPath,
            missions: pendingMissions.map((mission) => ({
              missionId: mission.id,
              directive: mission.directive,
            })),
          }),
        });

        if (!res.ok) return;
        const payload = await res.json();
        const waveResults = Array.isArray(payload?.wave) ? payload.wave : [];
        markWaveDispatchResults(report.id, waveIndex, waveResults);
      } catch (error) {
        console.error("[ReconReportPanel] Failed to dispatch wave:", error);
      } finally {
        setDispatching(false);
      }
    },
    [
      disabled,
      dispatching,
      markWaveDispatchResults,
      report.dispatchPlan,
      report.id,
      report.repoPath,
      setLaunchAll,
    ],
  );

  useEffect(() => {
    const plan = report.dispatchPlan;
    if (!plan?.launchAll) return;
    if (disabled || dispatching) return;

    const activeWave = plan.waves.find(
      (wave) => wave.waveIndex === plan.activeWaveIndex,
    );
    if (!activeWave || activeWave.status !== "pending") return;

    void launchWave(activeWave.waveIndex, true);
  }, [disabled, dispatching, launchWave, report.dispatchPlan]);

  const handleProceed = useCallback(() => {
    if (disabled) return;
    const directive = `RECON investigation of ${repoName} is complete and missions have been created. Call shadow_ops_context to load the briefing, identify the highest-priority planned mission, and dispatch ENGINEER against it now.`;
    enqueueSend(report.projectId, directive);
    dismissReport(report.id);
  }, [
    disabled,
    repoName,
    report.projectId,
    report.id,
    enqueueSend,
    dismissReport,
  ]);

  return (
    <div className="flex flex-col bg-black/85 backdrop-blur-md border border-sky-400/20 rounded-xl shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-sky-400/15 bg-sky-400/[0.04]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0 animate-pulse" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
            RECON REPORT
          </span>
          <span className="text-[10px] font-mono text-white/30 truncate ml-1">
            {repoName}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="text-white/30 hover:text-white/60 transition-colors p-1 rounded hover:bg-white/5"
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
          <button
            onClick={() => dismissReport(report.id)}
            className="text-white/30 hover:text-white/60 transition-colors p-1 rounded hover:bg-white/5"
            title="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Body */}
      {!collapsed && (
        <div className="px-4 py-3 text-[12px] text-white/65 leading-relaxed max-h-[360px] overflow-y-auto">
          {report.output ? (
            renderMarkdown(report.output)
          ) : (
            <span className="text-white/25 italic">No output captured.</span>
          )}
        </div>
      )}

      {!collapsed && report.dispatchPlan && (
        <div className="px-3.5 pb-2">
          <DispatchPlanCard
            plan={report.dispatchPlan}
            disabled={disabled || dispatching}
            onLaunchWave={launchWave}
          />
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 px-3.5 py-2.5 border-t border-sky-400/15 bg-sky-400/[0.02]">
        {!report.dispatchPlan && (
          <button
            onClick={handleProceed}
            disabled={disabled}
            className="text-[11px] font-bold uppercase tracking-widest px-3 py-1.5 rounded border transition-all text-sky-400 border-sky-400/30 hover:bg-sky-400/10 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {hasPending ? "Queued…" : "Launch Engineer"}
          </button>
        )}
        <span className="text-[10px] font-mono text-white/20">
          {report.dispatchPlan
            ? "approve wave dispatches or issue a custom directive in chat"
            : "or issue a custom directive in chat"}
        </span>
      </div>
    </div>
  );
}
