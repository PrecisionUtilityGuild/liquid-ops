import { createHash } from "crypto";

export function buildEtag(payload: unknown): string {
  const serialized = JSON.stringify(payload, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort())
      : v,
  );
  return `W/"${createHash("sha1").update(serialized).digest("hex")}"`;
}

export function isNotModified(
  requestEtag: string | null,
  responseEtag: string,
): boolean {
  if (!requestEtag) return false;
  return requestEtag
    .split(",")
    .map((tag) => tag.trim())
    .includes(responseEtag);
}
