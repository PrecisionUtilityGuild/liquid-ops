export interface HandoffContractMeta {
  required: boolean;
  written: boolean;
  unit: string;
  missionId?: number;
  calls: number;
}

export interface JobOutputMeta {
  version: 1;
  handoff: HandoffContractMeta;
}

const META_PREFIX = "[LIQUID_OPS_META]";

export function normalizeToolName(toolName: string): string {
  return toolName.replace(/^mcp__[a-zA-Z0-9_\-]+__/, "");
}

export function appendOutputMeta(
  output: string,
  meta: JobOutputMeta,
): string {
  const body = output.trimEnd();
  return `${body}\n${META_PREFIX}${JSON.stringify(meta)}`;
}

export function parseOutputMeta(output: string): {
  cleanedOutput: string;
  meta: JobOutputMeta | null;
} {
  const lines = output.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.startsWith(META_PREFIX)) continue;
    const raw = line.slice(META_PREFIX.length).trim();
    try {
      const parsed = JSON.parse(raw) as JobOutputMeta;
      const cleaned = lines.slice(0, i).join("\n").trimEnd();
      return { cleanedOutput: cleaned, meta: parsed };
    } catch {
      return { cleanedOutput: output, meta: null };
    }
  }
  return { cleanedOutput: output, meta: null };
}
