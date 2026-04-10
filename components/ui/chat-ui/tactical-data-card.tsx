import type { DataCardMessage } from "../../../lib/chat-types";
import { CardHeader, CARD_HEADER } from "./data-card-header";
import { BriefingCard } from "./data-card-briefing";
import { TopographyCard } from "./data-card-topography";
import { HologramCard } from "./data-card-hologram";
import { ScoutCard } from "./data-card-scout";
import { AARCard } from "./data-card-aar";
import { JobCompleteCard } from "./data-card-job-complete";

export function TacticalDataCard({ message }: { message: DataCardMessage }) {
  const h = CARD_HEADER[message.cardKind];
  return (
    <div
      className={`rounded-lg border ${h.borderColor} bg-white/[0.02] px-3.5 py-3 text-[13px]`}
      style={{
        borderLeft: `2px solid ${h.dotColor.replace("bg-", "").includes("/") ? "currentColor" : ""}`,
      }}
    >
      <CardHeader kind={message.cardKind} />
      {message.cardKind === "recon_briefing" && (
        <BriefingCard payload={message.payload} />
      )}
      {message.cardKind === "recon_topography" && (
        <TopographyCard payload={message.payload} />
      )}
      {message.cardKind === "recon_hologram" && (
        <HologramCard payload={message.payload} />
      )}
      {message.cardKind === "recon_scout" && <ScoutCard payload={message.payload} />}
      {message.cardKind === "aar_scan" && <AARCard payload={message.payload} />}
      {message.cardKind === "job_complete" && (
        <JobCompleteCard payload={message.payload} unit={message.unit} />
      )}
      {message.cardKind === "engineer_ticker" && (
        <div className="text-[12px] font-mono text-orange-400/60">
          {String(message.payload ?? "Processing…")}
        </div>
      )}
    </div>
  );
}
