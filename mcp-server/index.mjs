#!/usr/bin/env node
import path from "path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import Database from "better-sqlite3";
import os from "os";

// ── Tool definitions ──────────────────────────────────────────────────────────
const TOOLS = [
  {
    name: "recon",
    description: "Dispatch a RECON unit (fire-and-forget). Returns jobId.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: { type: "string" },
        directive: { type: "string" },
      },
      required: ["repoPath", "directive"],
    },
  },
  {
    name: "engineer",
    description: "Dispatch an ENGINEER unit (fire-and-forget). Returns jobId.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: { type: "string" },
        directive: { type: "string" },
      },
      required: ["repoPath", "directive"],
    },
  },
  {
    name: "reset_session",
    description: "Request a fresh session for the next run.",
    inputSchema: {
      type: "object",
      properties: {
        reason: { type: "string" },
        repoPath: { type: "string" },
      },
      required: ["reason", "repoPath"],
    },
  },
  {
    name: "job_status",
    description: "Query the status and output of a background job.",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string", description: "Specific jobId to check" },
        repoPath: {
          type: "string",
          description: "Optional repoPath to list all jobs for",
        },
      },
    },
  },
  {
    name: "dispatch_wave",
    description:
      "Dispatch all ENGINEER jobs for a selected parallel wave. Returns all jobIds.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: { type: "string" },
        parentMissionId: {
          type: "number",
          description: "Optional parent mission to build the dispatch plan from",
        },
        missionIds: {
          type: "array",
          items: { type: "number" },
          description: "Optional explicit mission IDs to plan/dispatch",
        },
        wave: {
          type: "number",
          description:
            "Optional wave index to dispatch. Defaults to first available wave.",
        },
      },
      required: ["repoPath"],
    },
  },
];

const server = new Server(
  { name: "liquid-ops-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    if (name === "reset_session") {
      const dbPath = path.join(
        os.homedir(),
        ".mcp-liquid-shadow",
        "dbs",
        "liquid-ops.db",
      );
      const db = new Database(dbPath);
      db.prepare(
        "UPDATE overseer_sessions SET status = 'done' WHERE repo_path = ? AND role = 'OVERSEER'",
      ).run(args.repoPath);
      db.close();
      return {
        content: [
          {
            type: "text",
            text: `Next session for ${args.repoPath} will be fresh.`,
          },
        ],
      };
    }

    if (name === "job_status") {
      const { jobId, repoPath } = args;
      const url = new URL("http://127.0.0.1:3000/api/ai/jobs/status");
      if (jobId) url.searchParams.set("jobId", jobId);
      if (repoPath) url.searchParams.set("repoPath", repoPath);

      const res = await fetch(url.toString(), {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      }).catch((e) => {
        throw new Error(`Status check failed: ${e.message}`);
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(
          `Status check failed with status: ${res.status} - ${text}`,
        );
      }

      const data = await res.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }

    if (name === "dispatch_wave") {
      const { repoPath, parentMissionId, missionIds, wave } = args;
      if (!repoPath) throw new Error("repoPath is required");

      const planRes = await fetch("http://127.0.0.1:3000/api/shadow/dispatch-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoPath,
          parentMissionId,
          missionIds,
          includeClaimCheck: true,
        }),
      }).catch((e) => {
        throw new Error(`Dispatch plan request failed: ${e.message}`);
      });

      if (!planRes.ok) {
        const text = await planRes.text();
        throw new Error(
          `Dispatch plan request failed with status: ${planRes.status} - ${text}`,
        );
      }

      const plan = await planRes.json();
      const selectedWave =
        typeof wave === "number"
          ? plan.waves?.find((candidate) => candidate.waveIndex === wave)
          : plan.waves?.[0];

      if (!selectedWave) {
        throw new Error("No dispatchable wave available");
      }

      const reconRuntime = process.env.RECON_RUNTIME || "codex";
      const engineerRuntime = process.env.ENGINEER_RUNTIME || "codex";
      const overseerRuntime = process.env.OVERSEER_RUNTIME || "claude";
      const overseerModel = process.env.OVERSEER_MODEL || "";
      const overseerConfig = {
        unit: "OVERSEER",
        runtime: overseerRuntime,
        permissionMode: "bypassPermissions",
      };
      if (overseerModel) {
        overseerConfig.model = overseerModel;
      }
      const agentConfigs = [
        overseerConfig,
        { unit: "RECON", runtime: reconRuntime },
        { unit: "ENGINEER", runtime: engineerRuntime },
      ];

      const dispatchRes = await fetch("http://127.0.0.1:3000/api/ai/dispatch-wave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoPath,
          missions: (selectedWave.missions ?? []).map((mission) => ({
            missionId: mission.id,
          })),
          agentConfigs,
        }),
      }).catch((e) => {
        throw new Error(`Wave dispatch failed: ${e.message}`);
      });

      if (!dispatchRes.ok) {
        const text = await dispatchRes.text();
        throw new Error(
          `Wave dispatch failed with status: ${dispatchRes.status} - ${text}`,
        );
      }

      const result = await dispatchRes.json();
      const jobIds = (result.wave ?? [])
        .filter((item) => item.status === "dispatched")
        .map((item) => item.jobId);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                summary: `Wave ${selectedWave.waveIndex} dispatched (${jobIds.length} jobs)`,
                waveIndex: selectedWave.waveIndex,
                jobIds,
                result,
              },
              null,
              2,
            ),
          },
        ],
      };
    }

    if (name === "recon" || name === "engineer") {
      const { repoPath, directive } = args;

      // Forward the runtimes configured at spawn time so dispatch uses the right CLI
      const reconRuntime = process.env.RECON_RUNTIME || "codex";
      const engineerRuntime = process.env.ENGINEER_RUNTIME || "codex";
      const overseerRuntime = process.env.OVERSEER_RUNTIME || "claude";
      const overseerModel = process.env.OVERSEER_MODEL || "";
      const overseerConfig = {
        unit: "OVERSEER",
        runtime: overseerRuntime,
        permissionMode: "bypassPermissions",
      };
      if (overseerModel) {
        overseerConfig.model = overseerModel;
      }
      const agentConfigs = [
        overseerConfig,
        { unit: "RECON", runtime: reconRuntime },
        { unit: "ENGINEER", runtime: engineerRuntime },
      ];

      const res = await fetch("http://127.0.0.1:3000/api/ai/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unit: name, repoPath, directive, agentConfigs }),
      }).catch((e) => {
        throw new Error(`Dispatch failed: ${e.message}`);
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Dispatch failed with status: ${res.status} - ${text}`);
      }

      const data = await res.json();
      const jobId = data.jobId;

      return {
        content: [
          {
            type: "text",
            text: `${name.toUpperCase()} dispatched (jobId: ${jobId}).`,
          },
        ],
      };
    }

    throw new Error(`Tool ${name} not found`);
  } catch (err) {
    return {
      content: [{ type: "text", text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
server.connect(transport).catch(console.error);

process.stdin.on("end", () => {
  process.exit(0);
});
