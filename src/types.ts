export type RiskBand = "green" | "amber" | "red";

export type JointKey =
  | "lumbar"
  | "hip_front"
  | "hip_back"
  | "knee_front"
  | "knee_back"
  | "shoulder_bowling";

export type AnchorMap = Record<JointKey, { x: number; y: number }>;

export type JointFrame = {
  side?: string;
  units: string;
  moment_components: Record<string, number>;
  moment_res: number;
  x_norm: number;
  rate_res: number;
  risk_band: RiskBand;
  score_risk: number; // 0..1
  band_thresholds: { L: number; U: number };
};

export type Frame = {
  t: number;
  joints: Record<JointKey, JointFrame>;
};

export type OverlayJSON = {
  meta: Record<string, any>;
  frames: Frame[];
};
