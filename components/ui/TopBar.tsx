"use client";

import { useEffect, useState } from "react";
import { usePerfStore } from "../../store/perf-store";
import {
  useHasShadowProject,
  usePerfTier,
  useProjectActions,
  useProjectCount,
} from "@/hooks/store-selectors";

function StatusDot({
  label,
  status,
  title,
}: {
  label: string;
  status: "online" | "standby" | "offline";
  title?: string;
}) {
  const colors = {
    online: "bg-accent",
    standby: "bg-accent-warm",
    offline: "bg-danger",
  };

  return (
    <div className="flex items-center gap-2" title={title}>
      <div className={`h-1.5 w-1.5 rounded-full ${colors[status]}`} />
      <span className="text-text-dim text-[13px] uppercase tracking-[0.15em]">
        {label}
      </span>
    </div>
  );
}

export function TopBar() {
  const projectCount = useProjectCount();
  const hasShadow = useHasShadowProject();
  const qualityTier = usePerfTier();
  const perfCurrent = usePerfStore((s) => s.current);
  const { resetInitialized } = useProjectActions();
  const [agentsOnline, setAgentsOnline] = useState(false);

  useEffect(() => {
    fetch("/api/ai/orchestrate", { method: "OPTIONS" })
      .then((r) => setAgentsOnline(r.ok))
      .catch(() => setAgentsOnline(false));
  }, []);

  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-line px-4">
      <div className="flex items-center gap-3">
        <span className="text-text-secondary text-[14px] font-medium uppercase tracking-[0.2em]">
          Liquid Ops
        </span>
        <span className="text-text-dim text-[13px] tracking-wider">v0.1</span>
        <span className="text-text-dim text-[13px] tracking-wider">
          — {projectCount} base{projectCount !== 1 ? "s" : ""}
        </span>
        {perfCurrent && (
          <span className="text-text-dim text-[12px] tracking-wider uppercase">
            PERF {qualityTier} {perfCurrent.avgFps.toFixed(0)}fps p95{" "}
            {perfCurrent.p95FrameTime.toFixed(1)}ms
          </span>
        )}
      </div>
      <div className="flex items-center gap-4">
        <StatusDot label="System" status="online" />
        <StatusDot
          label="Shadow"
          status={hasShadow ? "online" : "offline"}
          title={
            hasShadow
              ? undefined
              : "No project has been indexed yet — run shadow_onboard to activate"
          }
        />
        <StatusDot
          label="Perf"
          status={qualityTier === "low" ? "standby" : "online"}
        />
        <StatusDot
          label="Agents"
          status={agentsOnline ? "standby" : "offline"}
        />
        <button
          onClick={resetInitialized}
          className="text-text-dim text-[12px] uppercase tracking-wider hover:text-text-secondary transition-colors ml-2"
        >
          Setup
        </button>
      </div>
    </header>
  );
}
