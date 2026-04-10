#!/usr/bin/env node
/**
 * Agent subprocess test suite
 * Tests claude and codex spawning, output parsing, MCP tools, and delegation.
 *
 * Usage: node scripts/test-agents.mjs [--test <name>]
 *   Tests: claude-basic, claude-mcp, claude-delegation, codex-basic, codex-output, full-chain
 */

import { spawn } from "child_process";
import process from "process";

const REPO_PATH = "/Users/a14a/Documents/liveprojects/liquid-ops";
const DELEGATION_MARKER = "%%DELEGATE%%";

const MCP_CONFIG = JSON.stringify({
  mcpServers: {
    "liquid-shadow": {
      command: "liquid-shadow-mcp",
      args: [],
      env: {},
      type: "stdio",
    },
  },
});

const SHADOW_TOOLS = [
  "mcp__liquid-shadow__shadow_ops_briefing",
  "mcp__liquid-shadow__shadow_recon_onboard",
  "mcp__liquid-shadow__shadow_ops_health",
  "mcp__liquid-shadow__shadow_search_symbol",
  "mcp__liquid-shadow__shadow_ops_chronicle",
].join(",");

// ── Helpers ──────────────────────────────────────────────────────────────────

const restEnv = { ...process.env };
delete restEnv.CLAUDECODE;

function pass(name, detail = "") {
  console.log(`  ✓ ${name}${detail ? ": " + detail : ""}`);
}
function fail(name, detail = "") {
  console.error(`  ✗ ${name}${detail ? ": " + detail : ""}`);
  process.exitCode = 1;
}

function spawnClaude(
  systemPrompt,
  userPrompt,
  extraArgs = [],
  timeoutMs = 40000,
) {
  return new Promise((resolve, reject) => {
    const args = [
      "-p",
      "--verbose",
      "--include-partial-messages",
      "--output-format=stream-json",
      "--no-session-persistence",
      "--mcp-config",
      MCP_CONFIG,
      "--allowedTools",
      SHADOW_TOOLS,
      "--permission-mode",
      "bypassPermissions",
      "--system-prompt",
      systemPrompt,
      ...extraArgs,
    ];
    const p = spawn("claude", args, {
      cwd: REPO_PATH,
      env: restEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    p.stdin.write(userPrompt);
    p.stdin.end();

    let out = "",
      err = "";
    p.stdout.on("data", (d) => {
      out += d;
    });
    p.stderr.on("data", (d) => {
      err += d;
    });
    p.on("close", (code) => resolve({ code, out, err }));
    setTimeout(() => {
      p.kill();
      reject(new Error(`Timeout after ${timeoutMs}ms`));
    }, timeoutMs);
  });
}

function spawnCodex(prompt, timeoutMs = 40000) {
  return new Promise((resolve, reject) => {
    const p = spawn("codex", ["exec", "--json", "--full-auto", prompt], {
      cwd: REPO_PATH,
      env: restEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "",
      err = "";
    p.stdout.on("data", (d) => {
      out += d;
    });
    p.stderr.on("data", (d) => {
      err += d;
    });
    p.on("close", (code) => resolve({ code, out, err }));
    setTimeout(() => {
      p.kill();
      reject(new Error(`Timeout after ${timeoutMs}ms`));
    }, timeoutMs);
  });
}

function parseClaudeStream(out) {
  const lines = out.split("\n").filter(Boolean);
  const result = {
    tools: [],
    textChunks: [],
    finalText: "",
    shadowToolCount: 0,
    mcpConnected: false,
  };
  for (const line of lines) {
    try {
      const d = JSON.parse(line);
      if (d.type === "system" && d.tools) {
        result.shadowToolCount = (d.tools || []).filter((t) =>
          t.includes("shadow"),
        ).length;
        result.mcpConnected = (d.mcp_servers || []).some(
          (s) => s.name === "liquid-shadow" && s.status === "connected",
        );
      }
      if (d.type === "stream_event") {
        const ev = d.event;
        if (
          ev?.type === "content_block_delta" &&
          ev.delta?.type === "text_delta"
        )
          result.textChunks.push(ev.delta.text);
        if (
          ev?.type === "content_block_start" &&
          ev.content_block?.type === "tool_use"
        )
          result.tools.push(ev.content_block.name);
      }
      if (d.type === "result" && d.result) result.finalText = d.result;
    } catch {}
  }
  result.accumulatedText = result.textChunks.join("");
  return result;
}

function parseCodexStream(out) {
  const lines = out.split("\n").filter(Boolean);
  const result = { tools: [], textChunks: [], finalText: "", completed: false };
  for (const line of lines) {
    try {
      const d = JSON.parse(line);
      // Streaming delta (may not always fire)
      if (d.type === "item.delta" && d.delta?.text)
        result.textChunks.push(d.delta.text);
      // Tool calls
      if (d.type === "item.started" && d.item?.type === "tool_call")
        result.tools.push(d.item.name);
      // Completed message — use as final text
      if (
        d.type === "item.completed" &&
        d.item?.type === "agent_message" &&
        d.item?.text
      ) {
        result.finalText = d.item.text;
        result.textChunks.push(d.item.text); // also add to chunks for unified accumulation
      }
      if (d.type === "session.completed") result.completed = true;
    } catch {}
  }
  // Deduplicate: if streaming chunks equal final text, don't double-count
  const streamed = result.textChunks.slice(0, -1).join(""); // all but last (which is item.completed)
  result.accumulatedText = streamed + result.finalText;
  return result;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

async function testClaudeBasic() {
  console.log("\n[1] Claude basic spawn + text output");
  try {
    const { code, out, err } = await spawnClaude(
      "You are a test agent. Reply with exactly the word: PONG",
      "PING",
      ["--tools", ""],
    );
    const parsed = parseClaudeStream(out);
    if (code === 0) {
      pass("exit code 0");
    } else {
      fail("exit code", code);
    }
    if (parsed.finalText.includes("PONG")) {
      pass("response contains PONG", parsed.finalText.trim());
    } else {
      fail("response missing PONG", parsed.finalText.trim());
    }
    if (parsed.textChunks.length > 0) {
      pass("streaming chunks received", parsed.textChunks.length);
    } else {
      fail("no streaming chunks");
    }
    if (err.trim()) console.log("  stderr:", err.slice(0, 100));
  } catch (e) {
    fail("threw", e.message);
  }
}

async function testClaudeMcp() {
  console.log("\n[2] Claude MCP tools available + shadow_ops_briefing");
  try {
    const { code, out, err } = await spawnClaude(
      `Call shadow_ops_briefing(repoPath: "${REPO_PATH}") immediately and report the active mission name. Do not ask for permission.`,
      "What is the active mission?",
    );
    const parsed = parseClaudeStream(out);
    if (parsed.shadowToolCount > 0) {
      pass("shadow tools loaded", parsed.shadowToolCount);
    } else {
      fail("no shadow tools in system init");
    }
    if (parsed.mcpConnected) {
      pass("liquid-shadow MCP connected");
    } else {
      fail("liquid-shadow MCP not connected");
    }
    if (parsed.tools.includes("mcp__liquid-shadow__shadow_ops_briefing")) {
      pass("shadow_ops_briefing called");
    } else {
      fail(
        "shadow_ops_briefing not called",
        `tools called: ${parsed.tools.join(", ") || "none"}`,
      );
    }
    if (parsed.finalText.toLowerCase().includes("mission")) {
      pass("mission info in response");
    } else {
      fail("no mission info", parsed.finalText.slice(0, 100));
    }
    if (code === 0) {
      pass("exit code 0");
    } else {
      fail("exit code", code);
    }
    if (err.includes("ERROR") || err.includes("failed"))
      console.log("  stderr snippet:", err.slice(0, 200));
  } catch (e) {
    fail("threw", e.message);
  }
}

async function testClaudeDelegation() {
  console.log("\n[3] Claude delegation marker detection");
  try {
    const { code, out } = await spawnClaude(
      `When the user says "delegate", emit this exact line and stop:\n%%DELEGATE%%{"delegate":"RECON","directive":"test task","context":"test context"}`,
      "delegate",
      ["--tools", ""],
    );
    const parsed = parseClaudeStream(out);
    const fullText = parsed.accumulatedText + parsed.finalText;
    const hasMarker = fullText.includes(DELEGATION_MARKER);
    if (hasMarker) {
      pass("delegation marker emitted");
    } else {
      fail("delegation marker missing", fullText.slice(0, 200));
    }

    // Parse it
    for (const line of fullText.split("\n")) {
      if (line.trim().startsWith(DELEGATION_MARKER)) {
        try {
          let raw = line.trim().slice(DELEGATION_MARKER.length);
          const dup = raw.indexOf(DELEGATION_MARKER);
          if (dup !== -1) raw = raw.slice(0, dup).trim();
          const json = JSON.parse(raw);
          if (json.delegate === "RECON") {
            pass("delegate=RECON");
          } else {
            fail("wrong delegate", json.delegate);
          }
          if (json.directive) {
            pass("directive present", json.directive);
          } else {
            fail("missing directive");
          }
        } catch {
          fail("delegation JSON malformed", line);
        }
        break;
      }
    }
    if (code === 0) {
      pass("exit code 0");
    } else {
      fail("exit code", code);
    }
  } catch (e) {
    fail("threw", e.message);
  }
}

async function testCodexBasic() {
  console.log("\n[4] Codex basic spawn + output");
  try {
    const { code, out, err } = await spawnCodex(
      "Reply with exactly the word: PONG. Do nothing else.",
    );
    const parsed = parseCodexStream(out);
    if (code === 0) {
      pass("exit code 0");
    } else {
      fail("exit code", `${code} stderr: ${err.slice(0, 100)}`);
    }
    if (parsed.accumulatedText.includes("PONG")) {
      pass(
        "response contains PONG",
        parsed.accumulatedText.trim().slice(0, 50),
      );
    } else {
      fail("response missing PONG", parsed.accumulatedText.slice(0, 100));
    }
    if (err.trim()) console.log("  stderr:", err.slice(0, 100));
  } catch (e) {
    fail("threw", e.message);
  }
}

async function testCodexOutput() {
  console.log("\n[5] Codex output format parsing");
  try {
    const { code, out } = await spawnCodex(
      "List three colors, one per line. Nothing else.",
    );
    const lines = out.split("\n").filter(Boolean);
    const types = [
      ...new Set(
        lines.map((l) => {
          try {
            return JSON.parse(l).type;
          } catch {
            return "raw";
          }
        }),
      ),
    ];
    pass("event types seen", types.join(", "));
    const parsed = parseCodexStream(out);
    if (parsed.accumulatedText.length > 0) {
      pass("text extracted", parsed.accumulatedText.trim().slice(0, 80));
    } else {
      fail("no text extracted");
    }
    if (code === 0) {
      pass("exit code 0");
    } else {
      fail("exit code", code);
    }
  } catch (e) {
    fail("threw", e.message);
  }
}

async function testFullChain() {
  console.log(
    "\n[6] Full OVERSEER → delegation → parse chain (no subprocess, just swarm parser logic)",
  );
  // Simulate what swarm.ts does with a mock output stream
  // The marker must be on its own line — that's the contract OVERSEER follows
  const delegationLine = `${DELEGATION_MARKER}{"delegate":"RECON","directive":"analyze code","context":"test"}`;
  const mockClaudeOutput = [
    JSON.stringify({
      type: "system",
      subtype: "init",
      tools: ["mcp__liquid-shadow__shadow_ops_briefing"],
      mcp_servers: [{ name: "liquid-shadow", status: "connected" }],
    }),
    JSON.stringify({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Briefing retrieved.\n" },
      },
    }),
    JSON.stringify({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: delegationLine + "\n" },
      },
    }),
    JSON.stringify({
      type: "result",
      subtype: "success",
      result: "Briefing retrieved.\n" + delegationLine,
    }),
  ].join("\n");

  // Run through the same parse logic as swarm.ts
  let accumulated = "";
  const events = [];
  for (const line of mockClaudeOutput.split("\n")) {
    if (!line.trim()) continue;
    try {
      const data = JSON.parse(line);
      if (data.type === "stream_event") {
        const ev = data.event;
        if (
          ev?.type === "content_block_delta" &&
          ev.delta?.type === "text_delta"
        ) {
          accumulated += ev.delta.text;
          const visible = ev.delta.text
            .split("\n")
            .filter((l) => !l.trim().startsWith(DELEGATION_MARKER))
            .join("\n");
          if (visible.trim()) events.push({ type: "text", content: visible });
        }
      }
      if (data.type === "result" && data.result) {
        if (!accumulated.includes(data.result)) accumulated += data.result;
      }
    } catch {}
  }

  // Check delegation detection
  let delegation = null;
  for (const line of accumulated.split("\n")) {
    if (line.trim().startsWith(DELEGATION_MARKER)) {
      try {
        delegation = JSON.parse(line.trim().slice(DELEGATION_MARKER.length));
      } catch {}
    }
  }

  if (delegation) {
    pass("delegation detected in accumulated output");
  } else {
    fail("delegation not detected", accumulated.slice(0, 200));
  }
  if (delegation?.delegate === "RECON") {
    pass("delegate=RECON");
  } else {
    fail("wrong delegate");
  }
  const textEvents = events.filter((e) => e.type === "text");
  if (textEvents.length > 0) {
    pass("text events emitted", textEvents.length);
  } else {
    fail("no text events");
  }
  const hasMarkerInText = textEvents.some((e) =>
    e.content.includes(DELEGATION_MARKER),
  );
  if (!hasMarkerInText) {
    pass("delegation marker suppressed from visible text");
  } else {
    fail("delegation marker leaked into visible text");
  }
}

// ── Runner ────────────────────────────────────────────────────────────────────

const ALL_TESTS = {
  "claude-basic": testClaudeBasic,
  "claude-mcp": testClaudeMcp,
  "claude-delegation": testClaudeDelegation,
  "codex-basic": testCodexBasic,
  "codex-output": testCodexOutput,
  "full-chain": testFullChain,
};

async function main() {
  const arg = process.argv.indexOf("--test");
  const only = arg !== -1 ? process.argv[arg + 1] : null;
  const tests = only ? { [only]: ALL_TESTS[only] } : ALL_TESTS;

  if (only && !ALL_TESTS[only]) {
    console.error(
      `Unknown test: ${only}. Available: ${Object.keys(ALL_TESTS).join(", ")}`,
    );
    process.exit(1);
  }

  console.log(`\n=== Agent Subprocess Tests ===`);
  console.log(`Repo: ${REPO_PATH}`);
  console.log(`Running: ${Object.keys(tests).join(", ")}\n`);

  const start = Date.now();
  for (const [, fn] of Object.entries(tests)) {
    await fn();
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n=== Done in ${elapsed}s ===`);
  console.log(
    process.exitCode ? "❌ Some tests failed" : "✅ All tests passed",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
