"use client";

import { useState } from "react";
import { useProjectActions, useProjects } from "@/hooks/store-selectors";
import { SetupWizardProjectCard } from "./SetupWizardProjectCard";

export function SetupWizard() {
  const projects = useProjects();
  const {
    addProject,
    removeProject,
    updateProjectStats,
    updateShadowData,
    markIndexed,
    setInitialized,
  } = useProjectActions();
  const [inputPath, setInputPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddProject = async () => {
    if (!inputPath.trim()) return;

    setLoading(true);
    setError(null);

    try {
      // 1. Validate path exists
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: inputPath.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error);
        setLoading(false);
        return;
      }

      // Check for duplicate
      if (projects.some((p) => p.path === data.path)) {
        setError("Project already registered");
        setLoading(false);
        return;
      }

      const project = addProject(data.path, data.name);

      // 2. Try to fetch Shadow Intelligence data first
      try {
        const shadowRes = await fetch("/api/shadow/project-state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ repoPath: data.path }),
        });

        const shadowJson = await shadowRes.json();
        const projectShadow = shadowJson.results?.[data.path];

        if (shadowRes.ok && projectShadow) {
          // Shadow data found!
          updateProjectStats(project.id, {
            files: projectShadow.stats.files,
            symbols: projectShadow.stats.symbols,
          });
          updateShadowData(project.id, {
            topography: projectShadow.topography,
            gravity: projectShadow.gravity,
            activeMissions: projectShadow.activeMissions,
            missions: projectShadow.stats.missions,
            lastIndexed: projectShadow.stats.lastIndexed,
          });

          markIndexed(project.id);
          setLoading(false);
          setInputPath("");
          return; // Exit early, we have the best data
        }
      } catch (shadowError) {
        console.warn(
          "Shadow fetch failed, falling back to basic scan",
          shadowError,
        );
      }

      // 3. Fallback to basic FS estimation if Shadow not available
      try {
        const indexRes = await fetch("/api/projects/index-project", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: data.path }),
        });
        const indexData = await indexRes.json();
        if (indexRes.ok) {
          updateProjectStats(project.id, {
            files: indexData.files,
            symbols: indexData.symbols,
          });
          markIndexed(project.id);
        }
      } catch {
        // Indexing failed but project is still added with placeholder stats
        updateProjectStats(project.id, {
          files: data.fileCount || 0,
          symbols: 0,
        });
      }

      setInputPath("");
    } catch {
      setError("Failed to validate path");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleAddProject();
  };

  const handleLaunch = () => {
    setInitialized();
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-bg-primary">
      <div className="w-full max-w-[600px] px-8">
        {/* Header */}
        <div className="mb-10">
          <h1 className="text-accent text-[11px] font-bold uppercase tracking-[0.4em] mb-2">
            Liquid Ops
          </h1>
          <p className="text-white/40 text-[11px] tracking-wide">
            Register your project folders to build the tactical map.
          </p>
        </div>

        {/* Project list */}
        {projects.length > 0 && (
          <div className="space-y-2 mb-6">
            {projects.map((project) => (
              <SetupWizardProjectCard
                key={project.id}
                project={project}
                onRemove={() => removeProject(project.id)}
              />
            ))}
          </div>
        )}

        {/* Input */}
        {projects.length < 8 && (
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              value={inputPath}
              onChange={(e) => {
                setInputPath(e.target.value);
                setError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="/path/to/your/project"
              className="flex-1 bg-white/5 border border-white/10 rounded px-4 py-2.5 text-white/90 text-[11px] font-mono placeholder:text-white/20 focus:outline-none focus:border-accent/50 transition-colors"
              disabled={loading}
            />
            <button
              onClick={handleAddProject}
              disabled={loading || !inputPath.trim()}
              className="bg-white/5 hover:bg-white/10 border border-white/10 rounded px-5 py-2.5 text-accent text-[10px] uppercase tracking-[0.15em] font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed"
            >
              {loading ? "..." : "Add Project"}
            </button>
          </div>
        )}

        {/* Error */}
        {error && <p className="text-danger text-[10px] mb-4">{error}</p>}

        {/* Counter */}
        <div className="flex items-center justify-between mb-8">
          <p className="text-white/20 text-[9px] uppercase tracking-wider">
            {projects.length} / 8 bases registered
          </p>
          {projects.length > 0 && (
            <p className="text-white/15 text-[9px]">
              {projects.reduce((sum, p) => sum + (p.stats?.files || 0), 0)}{" "}
              total files
            </p>
          )}
        </div>

        {/* Launch button */}
        {projects.length > 0 && (
          <button
            onClick={handleLaunch}
            className="w-full bg-accent/10 hover:bg-accent/20 border border-accent/30 rounded py-3 text-accent text-[11px] uppercase tracking-[0.3em] font-semibold transition-all hover:shadow-lg hover:shadow-accent/5"
          >
            Launch Command Center
          </button>
        )}

        {/* Hint */}
        {projects.length === 0 && (
          <p className="text-white/15 text-[9px] text-center mt-8">
            Add at least one project folder to continue.
          </p>
        )}
      </div>
    </div>
  );
}
