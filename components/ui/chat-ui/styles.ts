export const UNIT_STYLE: Record<
  string,
  { text: string; border: string; dot: string }
> = {
  OVERSEER: {
    text: "text-accent",
    border: "border-accent/30",
    dot: "bg-accent",
  },
  RECON: {
    text: "text-sky-400",
    border: "border-sky-400/30",
    dot: "bg-sky-400",
  },
  ENGINEER: {
    text: "text-orange-400",
    border: "border-orange-400/30",
    dot: "bg-orange-400",
  },
  ANALYST: {
    text: "text-amber-400",
    border: "border-amber-400/30",
    dot: "bg-amber-400",
  },
};

export const DOT_COLORS: Record<string, string> = {
  OVERSEER: "#8b9a6b",
  RECON: "#38bdf8",
  ENGINEER: "#fb923c",
  ANALYST: "#fbbf24",
};
