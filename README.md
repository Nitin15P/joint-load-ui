# Joint Load UI (Static Silhouette) — Cursor Project

Minimal React + Vite project to render a **static human silhouette** and overlay **6 animated joint-load markers**.

## Assets (in /public)

- `silhouette.svg` — your selected silhouette
- `anchors.json` — normalized joint anchor points (0..1)
- `joint_load_overlay.json` — your 300-frame sample dataset

## Run

```bash
npm install
npm run dev
```

Open the printed URL (usually http://localhost:5173).

## Where to tweak the look

- `src/components/MarkerOverlay.tsx` — mapping from `score_risk` to size/glow
- `src/styles.css` — colors, glow, layout, overall polish
- `src/App.tsx` — controls, timeline behavior

## Current behavior

- Markers: size/glow = `score_risk`, color = `risk_band`.
- Silhouette is static (v1).
- Playback uses frame timestamps (`t`) for timing.
