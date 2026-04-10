import type { AARPayload, Mission } from "../../../lib/shadow-types";
import { MissionRow } from "./data-card-header";

export function AARCard({ payload }: { payload: unknown }) {
  const p = payload as AARPayload;
  const candidates: Mission[] =
    p?.briefing?.next_work_candidates ?? p?.next_work_candidates ?? [];

  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11px] text-amber-400/60 leading-relaxed">
        Post-operation scan complete.
      </div>
      {candidates.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/25 mb-1">
            Active Candidates
          </div>
          {candidates.slice(0, 3).map((m: Mission) => (
            <MissionRow key={m.id} m={m} />
          ))}
        </div>
      )}
    </div>
  );
}
