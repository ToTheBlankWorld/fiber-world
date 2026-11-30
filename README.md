<div align="center">

# 🛰️ Open Fiber Atlas (`fiber-world`)

**Interactive 3D WebGL global submarine & terrestrial optical fiber backbone explorer and real-time latency simulator**

[![React](https://img.shields.io/badge/React-18-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.172-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Zustand](https://img.shields.io/badge/Zustand-5.0-443E38?style=flat-square)](https://zustand-demo.pmnd.rs/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev/)

</div>

---

## ✨ Overview

**Live at:** [https://gfiber.cc.cd](https://gfiber.cc.cd)

**Open Fiber Atlas** renders **714 real subsea submarine cables** (from the TeleGeography Submarine Cable Map), **18 terrestrial fiber trunks**, **1,929 landing stations**, and **40 major IXP hubs** on a custom 3D WebGL globe. Click any fiber route or endpoint to trace physical light-speed propagation, inspect real cable ownership and landing geography, or sever links and trigger regional corridor outages with instant live Dijkstra rerouting.

---

## 🚀 Key Features

- **🌍 Custom 3D WebGL Optical Globe**
  - High-resolution baked Earth relief surface (`4096×2048`) paired with zoom-responsive vector coastlines, Natural Earth country & admin-1 boundaries, lakes, and 15° polar graticule lines.
  - Dual-layer zenith crown atmospheric aura plume, 3D starfield, and oblique horizon tilt + dynamic FOV transitions when zooming in close.
- **🔌 Single-Draw-Call Merged Cable Ribbons**
  - Centripetal Catmull-Rom cable splines across **732 systems** (`714` subsea + `18` terrestrial) with length-weighted optical glow, ambient data packets, pinpoint station halos, and GPU `DataTexture` state buffers.
  - Offscreen half-resolution GPU picking (`30 Hz` hover + click hit-testing) across cables, stations, and IXP hubs.
- **⚡ Real-Time Dijkstra Routing & Live Telemetry**
  - Cached binary-heap Dijkstra across **15,235 nodes** (`40` hubs, `1,929` stations, `13,266` junctions) and **37,576 directed edges** using physical refractive-index fiber delay (`(distKm / 204.19) * 1.055 + overhead`).
  - Imperative `60 fps` `PulseTelemetryBus` updates the live millisecond readout, `Outbound` / `Return` leg status, velocity sparkline, and active traceroute hop without React re-render overhead.
- **🌊 Motion & Visual Polish**
  - **Dotted Globe Startup Loader** (`thinking-orbs` `"Searching…"` orb) while initializing the WebGL scene and dataset.
  - **Cable Inspector Card** featuring a filled landmass mini-map silhouette, animated signal pulse, country chips, expandable owners/suppliers/landing-point metadata, global length percentile curve, and a simultaneous `2 ms`-lead WebGL2 **Distortion Wave** (`distortion-waves`) when clicking a cable path.
  - **Flowing Orbital Edge Aura** on floating HUD glass panels and the top-right route selector pill.
- **🛠️ Fault Simulation & Outage Scenarios**
  - Sever or repair individual cables directly from the Inspector or Traceroute drawer.
  - Toggle **7 regional corridor outage scenarios** (*Red Sea Cut*, *Transatlantic Blackout*, *Luzon & Malacca Cut*, *Transpacific Cut*, *Panama & Caribbean*, *English Channel Cut*, *Cape of Good Hope*) with automatic rerouting and `No viable path` isolation detection.
- **📱 Responsive, Accessible & Tested**
  - Dedicated desktop HUD (`1440×900`) and draggable mobile bottom sheet (`390×844`), full keyboard navigation (`Tab`, `ArrowUp`/`ArrowDown`, `Enter`, `Esc`), ARIA live announcements, `prefers-reduced-motion` support, and styled WebGL/data fallback states.

---

## 📸 Screenshots

| Desktop View (`LON → TYO`) | Cable Inspector |
| :---: | :---: |
| ![Desktop Default](screenshots/desktop-default.png) | ![Desktop Inspector](screenshots/desktop-inspector.png) |

| Red Sea Cut Outage Simulation | Mobile Layout (`390×844`) |
| :---: | :---: |
| ![Red Sea Cut Active](screenshots/desktop-red-sea-active.png) | ![Mobile Expanded](screenshots/mobile-expanded.png) |

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **UI & State** | React 18, TypeScript 5.7, Zustand 5, DM Sans Variable |
| **3D & Shaders** | Three.js `0.172`, Custom GLSL (`atlasShaders.ts`), GPU `DataTexture` & Offscreen Picking |
| **Effects & Motion** | `distortion-waves` (WebGL2 lens & chromatic rim), `thinking-orbs` (canvas dot globe), CSS `@property` orbital aura |
| **Geospatial & Data** | `d3-geo`, `topojson-client`, `world-atlas`, Natural Earth (`ne_10m` / `ne_50m`), TeleGeography Submarine Cable Map |
| **Build & QA** | Vite 6, Vitest + JSDOM, Playwright Chromium E2E |

---

## 🏁 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start development server
npm run dev
```

### Build & Preview Production Bundle

```bash
npm run build
npm run preview
```

---

## 🧪 Testing

```bash
# Run unit tests (Vitest: routing, geo math, scenarios)
npm run test

# Watch mode
npm run test:watch

# Run Playwright E2E suite (desktop, mobile 390x844, reduced motion)
npm run test:e2e
```

---

## 🗂️ Project Structure

```text
├── public/
│   └── data/                  # Runtime network topology, borders, scenarios, and Earth texture
├── scripts/
│   ├── cache/                 # Cached TeleGeography & Natural Earth source datasets
│   └── generate-data.ts       # Deterministic dataset & routing graph builder
├── src/
│   ├── components/            # HUD panels, CableInspector, RouteSelector, Traceroute, MobileSheet
│   ├── lib/                   # Dijkstra routing, Catmull-Rom geo smoothing, loader, telemetry bus
│   ├── scene/                 # Imperative Three.js globe, borders, stars, atmosphere, cables & camera rig
│   ├── state/                 # Zustand store & memoized selectors
│   └── styles/                # Tokens, obsidian glass surfaces, HUD & mobile stylesheets
└── tests/
    ├── e2e/                   # Playwright end-to-end tests
    └── *.test.ts              # Vitest unit suites
```

---

## 📦 Data Schema & Regeneration

Static assets served from `public/data/`:

| File | Size | Description |
| :--- | :---: | :--- |
| `hubs.json` | `4.8 KB` | 40 global IXP hub cities (`id`, `code`, `name`, `country`, `ixp`, `ixpNets`, `lat`, `lon`). |
| `cables.json` | `492.8 KB` | 732 optical systems (`714` subsea TeleGeography + `18` terrestrial trunks) with polylines, RFS, owners, suppliers, and landing stations. |
| `graph.json` | `5,187.8 KB` | Routing graph (`15,235` nodes across `40` hubs / `1,929` stations / `13,266` junctions and `37,576` directed edges). |
| `scenarios.json` | `9.3 KB` | 7 corridor outage polygons with precomputed intersecting cable IDs. |
| `borders.json` | `1,828.2 KB` | Vector coastlines, country/admin-1 borders, lakes, and filled landmass polygons. |
| `earth-surface.png` | `868.2 KB` | `4096×2048` equirectangular Earth land/ocean relief map. |

To regenerate data from cached sources (`scripts/cache/`):

```bash
npm run data

# Re-bake the 4096×2048 Earth relief PNG as well
npm run data -- --force-tex
```

---

## ⚠️ Known Notes

- **Terrestrial & Metro Backhaul:** Subsea cable paths and landing metadata come from TeleGeography Submarine Cable Map, while overland terrestrial trunks and station-to-hub metro links approximate backbone corridor geometry rather than street-level fiber conduits.
- **Browser Requirements:** Requires WebGL (WebGL 2 for `DistortionWave`, with automatic reduced-motion/crossfade and styled 2D SVG fallback if WebGL is unavailable).
