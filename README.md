# Open Fiber Atlas

An interactive 3D WebGL global submarine and terrestrial fiber-optic network atlas and real-time routing simulator built with React, TypeScript, Three.js, and Zustand.

## Features

- **3D WebGL Fiber Globe:** Custom Three.js scene with a 4096×2048 baked Earth land/relief surface (`world-atlas`), crisp vector coastlines, country borders, 15° graticule, dual-layer Fresnel blue atmosphere, and twinkling starfield.
- **Single-Draw-Call Merged Cable Ribbons:** Screen-space-expanded fiber ribbons for 701 cables (683 subsea, 18 terrestrial) and 1,550 landing stations + 40 IXP hubs, driven by a GPU `DataTexture` state buffer and half-resolution GPU picking.
- **Real-Time Routing Engine:** Binary-heap Dijkstra over 4,068 nodes and 10,314 directed edges using a physical fiber latency model (`(distKm / 204.19) * 1.055 + overhead`).
- **Live Comet Pulse & Telemetry:** 60fps imperative `PulseTelemetryBus` updates the live one-way/return millisecond readout, `Outbound` / `Return` leg tag, smooth Catmull-Rom velocity sparkline, and active traceroute hop highlight without React re-renders.
- **Fault Simulation & Outage Scenarios:** Sever or repair individual cables from the globe or traceroute, or toggle 7 regional corridor outage scenarios (Red Sea Cut, Transatlantic Blackout, Luzon & Malacca Cut, Transpacific Cut, Panama & Caribbean, English Channel Cut, Cape of Good Hope) with live rerouting and `No viable path` isolation detection.
- **Responsive & Accessible:** Dedicated desktop HUD (`1440×900`) and draggable mobile bottom sheet (`390×844`), keyboard navigation (`Tab`, `ArrowUp`/`ArrowDown`, `Enter`, `Esc`), ARIA live announcements, `prefers-reduced-motion` support, and styled WebGL/data error fallbacks.

## Screenshots

- Desktop default (`LON → TYO`): `screenshots/desktop-default.png`
- Desktop with Red Sea Cut active: `screenshots/desktop-red-sea-active.png`
- Mobile collapsed (`390×844`): `screenshots/mobile-collapsed.png`
- Mobile expanded (`390×844`): `screenshots/mobile-expanded.png`

## Quick Start

```bash
npm install
npm run dev
```

### Build & Preview

```bash
npm run build
npm run preview
```

### Tests

```bash
# Unit tests (Vitest)
npm run test

# End-to-end tests + screenshots (Playwright)
npm run test:e2e
```

## Data Schema & Regeneration

Static data files live in `public/data/` and are loaded client-side at runtime:

| File | Description |
|---|---|
| `public/data/hubs.json` | 40 global IXP hub cities (`id`, `code`, `name`, `country`, `ixp`, `ixpNets`, `lat`, `lon`). |
| `public/data/cables.json` | 701 subsea and terrestrial fiber systems (`id`, `name`, `kind`, `lengthKm`, `rfs`, `owners`, `stationCount`, `polylines`). |
| `public/data/graph.json` | Routing graph (`nodes` and directed `edges` with `distKm`, `latencyMs`, `cableId`, `kind`). |
| `public/data/scenarios.json` | 7 corridor outage polygons and precomputed intersecting cable IDs. |
| `public/data/borders.json` | Vector coastline and country border segments extracted from `world-atlas` (`countries-110m.json`). |
| `public/data/earth-surface.png` | 4096×2048 equirectangular land/ocean relief texture baked from `world-atlas` (`land-50m.json`). |

To regenerate the dataset deterministically (`mulberry32(20261129)`):

```bash
npm run data
# Pass --force-tex to also re-bake earth-surface.png
npm run data -- --force-tex
```

## Architecture

- **Scene (`src/scene/`):** Imperative Three.js engine (`GlobeScene`) managing `GlobeMesh`, `GlobeBorders`, `AtmosphereLayer`, `StarsLayer`, `CableLayer`, `RouteLayer`, `PulseLayer`, `StationLayer`, and `CameraRig`. Picking runs at 30Hz via an offscreen half-res `WebGLRenderTarget`.
- **State (`src/state/`):** Zustand store (`useAtlasStore`) holds discrete UI/network state (endpoints, severed union, active scenarios, filters, modals) while `PulseTelemetryBus` (`src/lib/animation.ts`) streams per-frame pulse metrics directly to DOM/SVG refs.
- **Routing (`src/lib/routing.ts`):** Cached binary-heap Dijkstra with deterministic tie-breaking `(latencyMs, edgeCount, distKm)` and consecutive-cable hop grouping.

## Performance & Browser Support

- Initial production JS bundle is under 200 KB gzipped across chunks; total JSON dataset is ~1.40 MB uncompressed.
- Targets 60fps on desktop (DPR capped at 2) and 30fps on mobile (DPR capped at 1.5, reduced star/sphere density).
- Requires WebGL 1 or 2; displays a styled 2D SVG fallback card if WebGL context creation fails.

## Known Limitations

- Cable routes and RFS/owner metadata are generated from realistic maritime chokepoint corridors rather than live carrier telemetry.
- Station-to-hub metro links approximate local backhaul geometry rather than street-level fiber conduits.
