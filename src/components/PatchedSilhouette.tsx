import React, { useEffect, useMemo, useRef, useState } from "react";
import type { JointKey, RiskBand } from "../types";

type PatchDatum = {
  score: number;      // 0..1 (score_risk)
  band: RiskBand;     // green/amber/red
  pulse: number;      // 0..1 (spike intensity)
};

type Props = {
  svgUrl: string; // "/silhouette_with_patches.svg"
  data: Record<JointKey, PatchDatum>;
};

const PATCH_ID: Record<JointKey, string> = {
  lumbar: "patch_lumbar",
  hip_front: "patch_hip_front",
  hip_back: "patch_hip_back",
  knee_front: "patch_knee_front",
  knee_back: "patch_knee_back",
  shoulder_bowling: "patch_shoulder_bowling",
};

// Base palette anchors (smoothly interpolated by score)
const BASE_GREEN = "#35d07f";
const BASE_AMBER = "#ffbf3c";
const BASE_RED = "#ff4d4d";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function createSvgEl<K extends keyof SVGElementTagNameMap>(tag: K) {
  return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const bigint = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => v.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function lerpColor(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bch = Math.round(ca.b + (cb.b - ca.b) * t);
  return rgbToHex(r, g, bch);
}

// 0..1 score → smooth green→amber→red color
function scoreToColor(score: number): string {
  const s = clamp01(score);
  if (s <= 0.5) {
    const t = s / 0.5;
    return lerpColor(BASE_GREEN, BASE_AMBER, t);
    } else {
    const t = (s - 0.5) / 0.5;
    return lerpColor(BASE_AMBER, BASE_RED, t);
  }
}

export default function PatchedSilhouette({ svgUrl, data }: Props) {
  const [svgText, setSvgText] = useState<string>("");
  const hostRef = useRef<HTMLDivElement | null>(null);

  // Load SVG as text so the patch nodes are in the same DOM (easy to style)
  useEffect(() => {
    (async () => {
      const t = await fetch(svgUrl).then((r) => r.text());
      setSvgText(t);
    })();
  }, [svgUrl]);

  // Apply per-frame styles to the patch elements
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const svg = host.querySelector("svg");
    if (!svg) return;

    // One-time setup: ensure defs, per-patch radial masks and overlay clones
    let defs = svg.querySelector("defs#jlDefs") as SVGDefsElement | null;
    if (!defs) {
      defs = createSvgEl("defs");
      defs.setAttribute("id", "jlDefs");
      svg.insertBefore(defs, svg.firstChild);
    }

    (Object.keys(PATCH_ID) as JointKey[]).forEach((jointKey) => {
      const srcId = PATCH_ID[jointKey];
      const base = svg.querySelector<SVGPathElement>(`#${CSS.escape(srcId)}`);
      if (!base) return;

      // Geometry
      const bbox = base.getBBox();
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;
      const r = Math.max(bbox.width, bbox.height) / 2;

      // Per-patch radial fill gradient + mask (controls fill amount by score)
      const gradId = `jlFillGrad-${srcId}`;
      const maskId = `jlFillMask-${srcId}`;

      let grad = defs!.querySelector<SVGRadialGradientElement>(`#${CSS.escape(gradId)}`);
      if (!grad) {
        grad = createSvgEl("radialGradient");
        grad.setAttribute("id", gradId);
        grad.setAttribute("gradientUnits", "userSpaceOnUse");
        grad.setAttribute("cx", String(cx));
        grad.setAttribute("cy", String(cy));
        grad.setAttribute("r", String(r));
        // Four stops: white up to radius threshold, then black (mask: white=visible)
        const s0 = createSvgEl("stop");
        const s1 = createSvgEl("stop");
        const s2 = createSvgEl("stop");
        const s3 = createSvgEl("stop");
        s0.setAttribute("offset", "0");
        s0.setAttribute("stop-color", "#ffffff");
        s1.setAttribute("offset", "0.5");
        s1.setAttribute("stop-color", "#ffffff");
        s2.setAttribute("offset", "0.5");
        s2.setAttribute("stop-color", "#000000");
        s3.setAttribute("offset", "1");
        s3.setAttribute("stop-color", "#000000");
        grad.append(s0, s1, s2, s3);
        defs!.appendChild(grad);
      }

      let mask = defs!.querySelector<SVGMaskElement>(`#${CSS.escape(maskId)}`);
      if (!mask) {
        mask = createSvgEl("mask");
        mask.setAttribute("id", maskId);
        mask.setAttribute("maskUnits", "userSpaceOnUse");
        mask.setAttribute("maskContentUnits", "userSpaceOnUse");
        const mrect = createSvgEl("rect");
        mrect.setAttribute("x", String(bbox.x));
        mrect.setAttribute("y", String(bbox.y));
        mrect.setAttribute("width", String(bbox.width));
        mrect.setAttribute("height", String(bbox.height));
        mrect.setAttribute("fill", `url(#${gradId})`);
        mask.appendChild(mrect);
        defs!.appendChild(mask);
      }

      // Add overlay fill clone if missing
      let fillClone = svg.querySelector<SVGPathElement>(`#${CSS.escape(srcId)}-fill`);
      if (!fillClone) {
        fillClone = base.cloneNode(true) as SVGPathElement;
        fillClone.setAttribute("id", `${srcId}-fill`);
        fillClone.classList.add("jlPatchFill");
        fillClone.setAttribute("mask", `url(#${maskId})`);
        // Place after base so it renders above
        base.after(fillClone);
      }

      // Add contour overlay clone and its radial gradient if missing
      const contourGradId = `jlContourGrad-${srcId}`;
      let contourGrad = defs!.querySelector<SVGRadialGradientElement>(`#${CSS.escape(contourGradId)}`);
      if (!contourGrad) {
        contourGrad = createSvgEl("radialGradient");
        contourGrad.setAttribute("id", contourGradId);
        contourGrad.setAttribute("gradientUnits", "userSpaceOnUse");
        contourGrad.setAttribute("cx", String(cx));
        contourGrad.setAttribute("cy", String(cy));
        contourGrad.setAttribute("r", String(r));
        // Build 12 rings, ~5px thickness, smaller gaps for distinct contours.
        // Each ring fades outward (inner edge brighter, outer edge dimmer), and
        // overall ring intensity decays with radius to maximize center intensity.
        const ringCount = 12;
        const ringWidthPx = 5;
        const gapPx = 2;
        for (let i = 0; i < ringCount; i++) {
          const startPx = i * (ringWidthPx + gapPx);
          const endPx = startPx + ringWidthPx;
          const f0 = Math.max(0, Math.min(1, startPx / r));
          const f1 = Math.max(0, Math.min(1, endPx / r));
          // Radial falloff per ring: center strongest, outer rings weaker
          const t = ringCount > 1 ? (i / (ringCount - 1)) : 0;
          const base = Math.pow(1 - t, 2.2); // higher degree of fading
          const innerAlpha = 0.25 + 0.75 * base; // 0.25..1.0
          const outerAlpha = innerAlpha * 0.65;  // fade across the ring
          const sA = createSvgEl("stop");
          const sB = createSvgEl("stop");
          const sC = createSvgEl("stop");
          const sD = createSvgEl("stop");
          sA.setAttribute("offset", String(Math.max(0, f0 - 0.0005)));
          sA.setAttribute("stop-color", "#000000");
          sA.setAttribute("stop-opacity", "0");
          sB.setAttribute("offset", String(f0));
          sB.setAttribute("stop-color", "#ffffff");
          sB.setAttribute("stop-opacity", String(innerAlpha));
          sC.setAttribute("offset", String(f1));
          sC.setAttribute("stop-color", "#ffffff");
          sC.setAttribute("stop-opacity", String(outerAlpha));
          sD.setAttribute("offset", String(Math.min(1, f1 + 0.0005)));
          sD.setAttribute("stop-color", "#000000");
          sD.setAttribute("stop-opacity", "0");
          contourGrad.append(sA, sB, sC, sD);
        }
        // Ensure outside is transparent
        const sEnd = createSvgEl("stop");
        sEnd.setAttribute("offset", "1");
        sEnd.setAttribute("stop-color", "#000000");
        sEnd.setAttribute("stop-opacity", "0");
        contourGrad.appendChild(sEnd);
        defs!.appendChild(contourGrad);
      }

      let contourClone = svg.querySelector<SVGPathElement>(`#${CSS.escape(srcId)}-contours`);
      if (!contourClone) {
        contourClone = base.cloneNode(true) as SVGPathElement;
        contourClone.setAttribute("id", `${srcId}-contours`);
        contourClone.classList.add("jlPatchContours");
        contourClone.setAttribute("fill", `url(#${contourGradId})`);
        contourClone.setAttribute("mask", `url(#${maskId})`);
        contourClone.style.filter = "blur(0.6px)";
        contourClone.style.transition = "opacity 700ms ease-out";
        base.after(contourClone);
      }
    });

    (Object.keys(PATCH_ID) as JointKey[]).forEach((jointKey) => {
      const id = PATCH_ID[jointKey];
      const el = svg.querySelector<SVGElement>(`#${CSS.escape(id)}`);
      if (!el) return;

      const d = data[jointKey] ?? { score: 0, band: "green", pulse: 0 };
      const score = clamp01(d.score);
      const pulse = clamp01(d.pulse);
      const color = scoreToColor(score);

      const glowPx = 2 + 16 * Math.sqrt(score);
      const pulseOpacity = pulse > 0 ? (0.05 + 0.55 * pulse) : 0;

      // Never reveal base patch shape; overlays handle all visuals
      el.style.fill = "transparent";
      el.style.opacity = "0";

      // Glow (neutral white-ish via CSS drop-shadow), controlled by CSS var
      el.classList.add("jlPatch");
      el.style.setProperty("--patchOpacity", score > 0 ? "0.18" : "0");
      el.style.setProperty("--patchGlow", `${glowPx}px`);

      // Pulse (rare spikes) – enable/disable class so it doesn’t animate constantly
      if (pulseOpacity > 0.08) {
        el.classList.add("jlPatchPulse");
        el.style.setProperty("--pulseOpacity", String(Math.min(1, pulseOpacity)));
      } else {
        el.classList.remove("jlPatchPulse");
        el.style.setProperty("--pulseOpacity", "0");
      }

      // Overlay fill (masked by fill%): stronger band color inside
      const srcId = PATCH_ID[jointKey];
      const fillEl = svg.querySelector<SVGPathElement>(`#${CSS.escape(srcId)}-fill`);
      const contourEl = svg.querySelector<SVGPathElement>(`#${CSS.escape(srcId)}-contours`);
      const grad = svg.querySelector<SVGRadialGradientElement>(`#${CSS.escape(`jlFillGrad-${srcId}`)}`);

      // Hide overlays entirely when score is zero to avoid any hint of shape
      const showOverlays = score > 0.0001;
      if (fillEl) fillEl.style.display = showOverlays ? "" : "none";
      if (contourEl) contourEl.style.display = showOverlays ? "" : "none";

      if (fillEl && grad) {
        // Fixed at 50% for comfort
        fillEl.setAttribute("fill", color);
        fillEl.style.opacity = "0.5";

        const thr = clamp01(score); // radial fill percentage 0..1
        // More fading towards edges (wider ramp)
        const edge = Math.max(0.14, 0.22 - 0.08 * score);
        // Update radial gradient stops: 0..thr-edge = white, thr+edge..1 = black (fade near edge)
        const stops = Array.from(grad.querySelectorAll("stop"));
        if (stops.length >= 4) {
          stops[0].setAttribute("offset", "0");
          stops[0].setAttribute("stop-color", "#ffffff");
          stops[1].setAttribute("offset", String(Math.max(0, thr - edge)));
          stops[1].setAttribute("stop-color", "#ffffff");
          stops[2].setAttribute("offset", String(Math.min(1, thr + edge)));
          stops[2].setAttribute("stop-color", "#000000");
          stops[3].setAttribute("offset", "1");
          stops[3].setAttribute("stop-color", "#000000");
        }
      }
      // Contour overlay: radial rings within the filled region
      if (contourEl) {
        const brightness = 0.85 + 0.30 * pulse; // brightness pulse
        const level = 0.45 + 0.40 * score; // stronger, more distinct contours
        contourEl.style.opacity = String(Math.min(1, level * brightness));

        // Tint ring gradient to the smooth color
        const contourGrad = svg.querySelector<SVGRadialGradientElement>(`#${CSS.escape(`jlContourGrad-${srcId}`)}`);
        if (contourGrad) {
          const ringStops = Array.from(contourGrad.querySelectorAll("stop"));
          for (const st of ringStops) {
            const so = st.getAttribute("stop-opacity");
            if (so && Number(so) > 0) {
              st.setAttribute("stop-color", color);
            }
          }
        }
      }
    });
  }, [data, svgText]);

  return (
    <div
      ref={hostRef}
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        opacity: 0.98,
      }}
      // Inline SVG so we can style patch nodes by id
      dangerouslySetInnerHTML={{ __html: svgText }}
    />
  );
}
