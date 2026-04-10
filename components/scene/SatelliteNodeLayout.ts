export const SATELLITE_OFFSETS = [
  {
    offset: [12, 0, 4],
    label: "ALPHA",
    platformType: "radar",
    defaultAccentColor: "#8b9a6b",
  },
  {
    offset: [-12, 0, -6],
    label: "BRAVO",
    platformType: "construction",
    defaultAccentColor: "#b8956a",
  },
  {
    offset: [4, 0, -14],
    label: "CHARLIE",
    platformType: "comms",
    defaultAccentColor: "#6a8b7a",
  },
] as const;
