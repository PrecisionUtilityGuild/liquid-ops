"use client";

import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useEffect,
} from "react";

import dynamic from "next/dynamic";
import { TopBar } from "@/components/ui/TopBar";
import { SetupWizard } from "@/components/ui/SetupWizard";
import {
  useProjectActions,
  useProjectCount,
  useProjectStoreInitialized,
  useSelectedEntity,
} from "@/hooks/store-selectors";
import { useJobWatcher } from "@/hooks/use-job-watcher";

// ── Error boundary for dynamic imports ────────────────────────────────────────

class UIErrorBoundary extends Component<
  { name: string; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `[UIErrorBoundary:${this.props.name}]`,
      error,
      info.componentStack,
    );
  }
  render() {
    if (this.state.error) return null; // silent fail — don't crash the whole page
    return this.props.children;
  }
}

// ── Dynamic imports ────────────────────────────────────────────────────────────

const CommandCenter = dynamic(
  () =>
    import("@/components/scene/CommandCenter").then((mod) => mod.CommandCenter),
  { ssr: false },
);
const SidePanel = dynamic(
  () => import("@/components/ui/SidePanel").then((mod) => mod.SidePanel),
  {
    ssr: false,
    loading: () => (
      <aside className="w-[320px] shrink-0 border-l border-white/[0.05] bg-bg-primary" />
    ),
  },
);
const ChatOverlay = dynamic(
  () => import("@/components/ui/ChatOverlay").then((mod) => mod.ChatOverlay),
  { ssr: false, loading: () => null },
);
const ReconReportPanel = dynamic(
  () =>
    import("@/components/ui/ReconReportPanel").then(
      (mod) => mod.ReconReportPanel,
    ),
  { ssr: false, loading: () => null },
);
const FieldPersonnel = dynamic(
  () =>
    import("@/components/ui/FieldPersonnel").then((mod) => mod.FieldPersonnel),
  { ssr: false, loading: () => null },
);

export default function Home() {
  const initialized = useProjectStoreInitialized();
  const projectCount = useProjectCount();
  const selectedEntity = useSelectedEntity();
  const projectsExist = projectCount > 0;
  const { refreshShadowStatus, refreshMissionsOnly } = useProjectActions();
  useJobWatcher();
  const showEntityOverlays = !!selectedEntity;
  const showMotherbaseOverlays = selectedEntity?.type === "MOTHERBASE";

  // Refresh Shadow status on load, then poll missions
  useEffect(() => {
    if (initialized && projectsExist) {
      refreshShadowStatus();

      // Setup a background poller just for mission updates every 5 seconds
      // so we reflect IDE and CLI changes too.
      const poller = setInterval(() => {
        void refreshMissionsOnly();
      }, 5000);

      return () => clearInterval(poller);
    }
  }, [initialized, projectsExist, refreshMissionsOnly, refreshShadowStatus]);

  // Show setup wizard if no projects registered or not initialized
  if (!initialized || !projectsExist) {
    return <SetupWizard />;
  }

  return (
    <div className="flex h-screen w-screen flex-col">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <div className="relative flex-1 h-full overflow-hidden">
          <UIErrorBoundary name="CommandCenter">
            <CommandCenter />
          </UIErrorBoundary>
          <UIErrorBoundary name="ReconReportPanel">
            <ReconReportPanel />
          </UIErrorBoundary>
          <Suspense fallback={null}>
            {showMotherbaseOverlays && (
              <UIErrorBoundary name="ChatOverlay">
                <ChatOverlay />
              </UIErrorBoundary>
            )}
            {showEntityOverlays && (
              <UIErrorBoundary name="FieldPersonnel">
                <FieldPersonnel />
              </UIErrorBoundary>
            )}
          </Suspense>
        </div>
        <UIErrorBoundary name="SidePanel">
          <SidePanel />
        </UIErrorBoundary>
      </div>
    </div>
  );
}
