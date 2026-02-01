import React from "react";
import type { AnchorMap, JointKey, RiskBand } from "../types";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeSqrt(v: number) {
  return Math.sqrt(clamp01(v));
}

function hash01(s: string, salt: string) {
  // deterministic 0..1 hash (fast, stable)
  let h = 2166136261;
  const str = s + "|" + salt;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function pct01(v: number) {
  return `${Math.round(v * 100)}%`;
}


export type MarkerDatum = {
  score: number; // 0..1
  band: RiskBand;
  pulse: number; // 0..1 (spike intensity)
};

export type MarkerOverlayProps = {
  anchors: AnchorMap;
  data: Record<JointKey, MarkerDatum>;
  showLabels?: boolean;
};

const LABELS: Record<JointKey, string> = {
  lumbar: "Lumbar",
  hip_front: "Hip (Front)",
  hip_back: "Hip (Back)",
  knee_front: "Knee (Front)",
  knee_back: "Knee (Back)",
  shoulder_bowling: "Shoulder (Bowling)",
};

export default function MarkerOverlay({ anchors, data, showLabels }: MarkerOverlayProps) {
  const entries = Object.entries(anchors) as Array<[JointKey, { x: number; y: number }]>;

  return (
    <>
      {entries.map(([key, pt]) => {
        const d = data[key];
        const score = d ? clamp01(d.score) : 0;
        const band = d ? d.band : ("green" as RiskBand);
        const pulse = d ? clamp01(d.pulse) : 0;
        // Visual mapping (tweak in UI polish)
        const s = Math.sqrt(score);
        const sizePx = 10 + s * 20; // core size
        const glowOpacity = 0.12 + 0.55 * score;
        // 3 “lumps” for an organic halo (deterministic per joint)
        const g1x = 0.40 + 0.20 * hash01(key, "g1x");
        const g1y = 0.35 + 0.25 * hash01(key, "g1y");
        const g2x = 0.55 + 0.22 * (hash01(key, "g2x") - 0.5);
        const g2y = 0.60 + 0.22 * (hash01(key, "g2y") - 0.5);
        const g3x = 0.50 + 0.26 * (hash01(key, "g3x") - 0.5);
        const g3y = 0.50 + 0.26 * (hash01(key, "g3y") - 0.5);


        return (
          <div
            key={key}
            className={`marker ${band}`}
            style={{
              left: `${pt.x * 100}%`,
              top: `${pt.y * 100}%`,
              width: `${sizePx}px`,
              height: `${sizePx}px`,
              opacity: 0.96,
              ["--glowOpacity" as any]: glowOpacity,
              ["--pulseOpacity" as any]: (0.05 + 0.85 * pulse),
              ["--pulseScale" as any]: (1 + 1.25 * pulse),
              ["--g1x" as any]: pct01(g1x),
              ["--g1y" as any]: pct01(g1y),
              ["--g2x" as any]: pct01(g2x),
              ["--g2y" as any]: pct01(g2y),
              ["--g3x" as any]: pct01(g3x),
              ["--g3y" as any]: pct01(g3y),

            }}
            
            title={`${LABELS[key]} • ${band.toUpperCase()} • ${(score * 100).toFixed(0)}%`}
          >
            <div className="pulseRing" />

            {showLabels ? (
              <div
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(calc(-50% + 20px), -50%)",
                  fontSize: 12,
                  color: "rgba(255,255,255,0.82)",
                  whiteSpace: "nowrap",
                  textShadow: "0 2px 10px rgba(0,0,0,0.6)",
                  pointerEvents: "none",
                }}
              >
                {LABELS[key]}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
