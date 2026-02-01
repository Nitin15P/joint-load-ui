import React, { useEffect, useMemo, useRef, useState } from "react";
import MarkerOverlay from "./components/MarkerOverlay";
import type { AnchorMap, JointKey, OverlayJSON } from "./types";
import PatchedSilhouette from "./components/PatchedSilhouette";


const JOINT_KEYS: JointKey[] = [
  "lumbar",
  "hip_front",
  "hip_back",
  "knee_front",
  "knee_back",
  "shoulder_bowling",
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

export default function App() {
  const [anchors, setAnchors] = useState<AnchorMap | null>(null);
  const [overlay, setOverlay] = useState<OverlayJSON | null>(null);
  const [rateCalib, setRateCalib] = useState<Record<JointKey, { p90: number; p99: number }>>(
    {} as any
  );
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showLabels, setShowLabels] = useState(false);

  const [frameIdx, setFrameIdx] = useState(0);

  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    async function load() {
      const a = await fetch("/anchors.json").then((r) => r.json());
      const o = await fetch("/joint_load_overlay.json").then((r) => r.json());
      setAnchors(a);
      setOverlay(o);
      // Compute per-joint rate thresholds (p90 and p99) from the whole sample
      const calib: any = {};
      for (const k of JOINT_KEYS) {
       const rates = o.frames.map((f: any) => f.joints[k]?.rate_res ?? 0).sort((a: number, b: number) => a - b);
       const pick = (p: number) => rates[Math.min(rates.length - 1, Math.floor(p * (rates.length - 1)))];
       calib[k] = { p90: pick(0.90), p99: pick(0.99) };
       }
      setRateCalib(calib);

      setFrameIdx(0);
    }
    load();
  }, []);

  const nFrames = overlay?.frames?.length ?? 0;
  const currentFrame = overlay?.frames?.[frameIdx];

  const markerData = useMemo(() => {
    const out: any = {};
  
    if (!currentFrame) {
      JOINT_KEYS.forEach((k) => {
        out[k] = { score: 0, band: "green", pulse: 0 };
      });
      return out;
    }
  
    JOINT_KEYS.forEach((k) => {
      const jf = currentFrame.joints[k];
  
      const score = clamp01(jf?.score_risk ?? 0);
      const band = jf?.risk_band ?? "green";
  
      // ---- NEW: pulse from rate_res ----
      const r = jf?.rate_res ?? 0;
      const p90 = rateCalib?.[k]?.p90 ?? 0;
      const p99 = rateCalib?.[k]?.p99 ?? Math.max(1e-6, p90 + 1e-6);
  
      // Map p90..p99 → 0..1
      const rawPulse = (r - p90) / (p99 - p90);
      const pulse = clamp01(rawPulse) * (score > 0.35 ? 1 : 0);
      // ----------------------------------
  
      out[k] = { score, band, pulse };
    });
  
    return out;
  }, [currentFrame, rateCalib]);


  useEffect(() => {
    if (!overlay || !isPlaying) return;

    function tick(ts: number) {
      if (!overlay) return;

      const lastTs = lastTsRef.current;
      lastTsRef.current = ts;

      if (lastTs == null) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const dt = ((ts - lastTs) / 1000) * speed;

      const curT = overlay.frames[frameIdx]?.t ?? 0;
      const targetT = curT + dt;

      let j = frameIdx;
      while (j < nFrames - 1 && overlay.frames[j].t < targetT) j++;
      if (j >= nFrames - 1) j = 0;

      setFrameIdx(j);
      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTsRef.current = null;
    };
  }, [overlay, isPlaying, speed, frameIdx, nFrames]);

  const onScrub = (v: number) => {
    if (!overlay) return;
    const idx = Math.round(clamp01(v) * (nFrames - 1));
    setFrameIdx(idx);
  };

  const scrubValue = nFrames > 1 ? frameIdx / (nFrames - 1) : 0;

  return (
    <div className="container">
      <div className="card">
        <div className="header">
          <h1 className="h1">Static Silhouette + Joint Load Overlay</h1>
          <p className="sub">6 markers • risk-band colors • driven by your 300-frame sample JSON</p>
        </div>

        <div className="viewer">
        <div className="stage">
  <div className="silWrap">
  {overlay ? (
  <PatchedSilhouette
    svgUrl="/silhouette_with_patches.svg"
    data={markerData}
  />
) : null}

  </div>
</div>

        </div>

        <div className="controls">
          <div className="row">
            <button className="btn" onClick={() => setIsPlaying((p) => !p)} disabled={!overlay}>
              {isPlaying ? "Pause" : "Play"}
            </button>

            <button className="btn" onClick={() => setFrameIdx(0)} disabled={!overlay}>
              Reset
            </button>

            <label style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, color: "rgba(255,255,255,0.75)", fontSize: 13 }}>
              <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
              Labels
            </label>
          </div>

          <div className="row">
            <span style={{ width: 62, color: "rgba(255,255,255,0.75)", fontSize: 13 }}>Speed</span>
            <select className="select" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              <option value={0.5}>0.5x</option>
              <option value={1}>1x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2x</option>
            </select>

            <div style={{ marginLeft: "auto", color: "rgba(255,255,255,0.70)", fontSize: 13 }}>
              t={currentFrame ? currentFrame.t.toFixed(3) : "--"}s • frame {frameIdx + 1}/{nFrames || "--"}
            </div>
          </div>

          <input
            className="slider"
            type="range"
            min={0}
            max={1}
            step={1 / Math.max(1, nFrames - 1)}
            value={scrubValue}
            onChange={(e) => onScrub(Number(e.target.value))}
            disabled={!overlay}
          />
        </div>
      </div>

      <div className="card">
        <div className="header">
          <h2 className="h1">Legend</h2>
          <p className="sub">Hover markers for tooltip (title).</p>
        </div>

        <div className="legend">
          <div className="legendItem">
            <span className="swatch" style={{ background: "var(--green)" }} />
            Green — Comfortable load
          </div>
          <div className="legendItem">
            <span className="swatch" style={{ background: "var(--amber)" }} />
            Amber — Elevated load
          </div>
          <div className="legendItem">
            <span className="swatch" style={{ background: "var(--red)" }} />
            Red — High load (coach focus)
          </div>

          <div className="small">
            Replace <code>public/joint_load_overlay.json</code> with real JSON later without changing code.
          </div>
        </div>
      </div>
    </div>
  );
}
