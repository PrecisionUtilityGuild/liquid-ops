# CLI Reference — Claude & Codex in liquid-ops

> Verified 2026-02-27 via live subprocess testing. Update this file when CLI versions change.

---

## Overview

| Unit     | Runtime    | Spawn Location        |
| -------- | ---------- | --------------------- |
| OVERSEER | Claude CLI | `lib/orchestrator.ts` |
| RECON    | Codex CLI  | `lib/orchestrator.ts` |
| ENGINEER | Codex CLI  | `lib/orchestrator.ts` |
| ANALYST  | Claude CLI | `lib/orchestrator.ts` |

---

## Claude CLI (`claude`)

### Version

`claude --version` → `2.1.41` (as of 2026-02-27)

### Spawn flags

```bash
claude \
  --resume <session_id>            # Resume prior session (cold-resume: injects history, NOT hot process)
  -p                               # Print mode (non-interactive, exits after one turn)
  --output-format stream-json      # JSONL output to stdout
  --verbose                        # Required alongside stream-json (errors without it)
  --dangerously-bypass-approvals   # Bypass all tool approval prompts
  --model <model>                  # Defaults to claude-opus-4-6
  --mcp-config <path>              # Path to MCP config JSON (optional, global config used if absent)
```

### Full spawn command (OVERSEER)

```bash
claude -p \
  --output-format stream-json \
  --verbose \
  --dangerously-bypass-approvals \
  --resume <session_id>            # omitted on first contact
```

**Prompt delivery:** via stdin (piped), NOT as a positional CLI arg.

### JSON event schema (stdout, one JSON object per line)

```jsonc
// 1. Init event — always first
{"type":"system","subtype":"init","session_id":"<uuid>","tools":["Bash","Read",...,"mcp__liquid-shadow__shadow_ops_log",...],"mcp_servers":[{"name":"liquid-shadow","status":"connected"}],"model":"claude-opus-4-6","permissionMode":"bypassPermissions"}

// 2. Text and tool_use events — streamed as assistant turns
{"type":"assistant","message":{"content":[{"type":"text","text":"Analyzing the..."}, {"type":"tool_use","id":"tu_01","name":"mcp__liquid-shadow__shadow_ops_log","input":{...}}]}}

// 3. Tool result — after each tool completes
{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"tu_01","content":[{"type":"text","text":"{...result json...}"}]}]}}

// 4. Session complete
{"type":"result","subtype":"success","result":"<final text>","session_id":"<uuid>","total_cost_usd":0.105}
```

### Key behaviours

- **`--resume`** injects prior session history at the start of the new turn. The process still exits after one turn.
- **`session_id`** from the `system` init event is the canonical ID to persist for next `--resume`.
- **MCP tools** are available globally via `~/.claude.json` and `~/.claude/` config. The `system.tools[]` array confirms what's loaded.
- **Text is streamed** inside `assistant.message.content[]` — one or more `text` blocks, then optional `tool_use` blocks.
- **Tool results are NOT streamed** — they appear complete in `user.message.content[].content`.

### What does NOT exist (common wrong assumptions)

- ❌ `stream_event` wrapper — there is no `{type:"stream_event",event:{...}}`
- ❌ `content_block_delta` — no delta streaming in stream-json; full text per `assistant` event
- ❌ Piping prompt as a positional arg — must use stdin

---

## Codex CLI (`codex`)

### Version

`codex --version` → check with `codex --version` (updated periodically)

### Spawn flags

```bash
codex exec \
  --json                                        # JSONL output to stdout
  --dangerously-bypass-approvals-and-sandbox    # Full file access, no approval prompts
  "<prompt>"                                    # Prompt as positional arg (NOT stdin)
```

### Full spawn command (RECON / ENGINEER)

```bash
codex exec \
  --json \
  --dangerously-bypass-approvals-and-sandbox \
  "<system_prompt>\n\n---\n\nDIRECTIVE:\n<user_directive>"
```

**System prompt injection:** prepended to the prompt string — Codex has no `--system-prompt` flag.  
**cwd must be repoPath** — shadow tools resolve paths relative to it.

### JSON event schema (stdout, one JSON object per line)

```jsonc
// 1. Thread start (always first)
{"type":"thread.started","thread_id":"019c9ea2-..."}

// 2. Turn start
{"type":"turn.started"}

// 3. Items (tool calls and messages):

// Reasoning — thinking trace (dimmed in UI)
{"type":"item.completed","item":{"id":"item_0","type":"reasoning","text":"**Analyzing the codebase...**"}}

// Text message from agent
{"type":"item.completed","item":{"id":"item_1","type":"agent_message","text":"I'll now look at the config..."}}

// MCP tool call starting
{"type":"item.started","item":{"id":"item_2","type":"call_tool","name":"mcp__liquid-shadow__shadow_ops_log","status":"in_progress"}}

// MCP tool call completed
{"type":"item.completed","item":{"id":"item_2","type":"call_tool","name":"mcp__liquid-shadow__shadow_ops_log","aggregated_output":"{...result...}","status":"completed"}}

// Shell command starting (Codex default capability)
{"type":"item.started","item":{"id":"item_3","type":"command_execution","command":"/bin/zsh -lc 'ls -1'","status":"in_progress"}}

// Shell command completed
{"type":"item.completed","item":{"id":"item_3","type":"command_execution","command":"/bin/zsh -lc 'ls -1'","aggregated_output":"README.md\napp\n...","exit_code":0,"status":"completed"}}

// 4. Turn end with token usage
{"type":"turn.completed","usage":{"input_tokens":24920,"cached_input_tokens":15744,"output_tokens":197}}
```

### Key behaviours

- **No session resume** — Codex has no `--resume` equivalent. Each run is stateless.
- **Prompt is a positional arg**, NOT stdin.
- **MCP tools** loaded from `~/.codex/config.toml` globally. No `--mcp-config` flag needed.
- **`item.started`** fires before a tool/command runs, `item.completed` fires after. Use `started` for UI "in progress" indicators.
- **`aggregated_output`** on `call_tool` is a string — parse it as JSON if the tool returns structured data.

### What does NOT exist (common wrong assumptions)

- ❌ `--full-auto` — replaced by `--dangerously-bypass-approvals-and-sandbox`
- ❌ `--resume` — no session continuity between Codex runs
- ❌ `stream_event` wrapper — events are raw top-level objects
- ❌ Stdin prompt delivery — must use positional arg

---

## MCP Tool Access

### Claude (OVERSEER / ANALYST)

- Global MCP servers configured in `~/.claude.json`
- Confirmed from `system.mcp_servers[]`: `liquid-shadow` → `status: "connected"`
- Tools appear in `system.tools[]` as `mcp__liquid-shadow__shadow_ops_log`, etc.

### Codex (RECON / ENGINEER)

- Global MCP config at `~/.codex/config.toml`
- Tools are silently available — no init event lists them
- Tools appear in `item.type === 'call_tool'` with `name: "mcp__liquid-shadow__shadow_ops_log"`

---

## Parser Implementation (`lib/swarm.ts`)

The output parser handles both CLIs in the same `agent.on('output')` handler:

```
Claude events  → handle: system (session_id), assistant (text/tool_use), user (tool_result), result
Codex events   → handle: item.started (call_tool/command_execution), item.completed (same types)
```

Both runtimes share the same unit-change detection logic:

- Tool name ending `__recon` → emit `unit_change: RECON`
- Tool name ending `__engineer` → emit `unit_change: ENGINEER`
- Tool name ending `__analyst` → emit `unit_change: ANALYST`
- After any tool result → emit `unit_change: <current_unit>` (back to caller)
