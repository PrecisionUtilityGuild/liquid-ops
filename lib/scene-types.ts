export type PlatformType =
  | "radar"
  | "construction"
  | "tower"
  | "comms"
  | "intel"
  | "archive";

export interface SatelliteDef {
  label: string;
  platformType: PlatformType;
  defaultAccentColor: string;
  offset?: [number, number, number];
}
