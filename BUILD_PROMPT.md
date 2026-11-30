# Build Prompt — Global Optical Backbone

**You are a senior creative front-end engineer and WebGL specialist. Build the complete site described below. Do not just plan it — implement it, run it, and verify it.**

Reference experience (visual/behavioral reference only): <https://gob.uixninja.com/>

Reference captures are in `./reference/` — study them first if you can view images:
- `loading.png` — loading screen
- `desktop-default.png` — default desktop state (London → Tokyo)
- `desktop-origin-picker.png` — origin hub picker open
- `desktop-outage-menu.png` — outage scenario menu open
- `desktop-red-sea-active.png` — Red Sea Cut active, rerouted path, fault state
- `mobile-collapsed.png` — mobile, collapsed telemetry sheet
- `mobile-route-expanded.png` — mobile, Route tab expanded
- `mobile-network.png` — mobile, Network tab expanded

> **Ownership / originality:** Recreate the *experience* from scratch. Do not scrape, copy, or reuse the reference site's code, data files, fonts, images, or other assets. Use the URL and screenshots only to understand layout, color, motion, and interaction. If you do not have rights to the name "Global Optical Backbone", rename the product (for example "Open Fiber Atlas" or "Backbone") and keep the same wordmark layout and experience. All data in this build should be original, generated, or openly licensed.

---

## 0. TL;DR for the builder

- Build a dark, cinematic **3D globe** of the world's subsea and terrestrial fiber-optic network.
- Users pick an origin and destination hub, watch a **live latency pulse** travel the route, inspect cables, **sever links**, apply **outage scenarios**, and see the network **reroute in real time**.
- Desktop: full-screen globe with a floating HUD — wordmark top-left, route selector top-right, telemetry bottom-left, network dock bottom-right, camera controls bottom-center.
- Mobile: route pill on top, globe in the middle, camera controls, and a draggable **bottom sheet** with Route / Network tabs.
- Stack: **React + TypeScript + Vite + three.js + Zustand + plain CSS custom properties**. No backend. No API keys. No UI kit. No `globe.gl`.
- Visual language: near-black canvas, electric blue fiber, white data, red faults, DM Sans, tabular numerals, glass panels, hairline borders, restrained motion.
- The numbers must be **real calculations** from the graph — never hardcoded UI values.
- The app must work at **1440×900** and **390×844**, be keyboard accessible, respect `prefers-reduced-motion`, and hold **60fps desktop / 30fps mobile**.
- No lorem ipsum, dead buttons, blank loading states, or console errors.
- Build autonomously. Make reasonable decisions and document them. Do not stop at a static mock.

---

## 1. Mission

Build a precision network-operations instrument that happens to be beautiful.

The first screen must instantly communicate: *this is the global fiber backbone, and I can explore it.* A stranger should be able to:

1. Drag the globe and zoom.
2. Pick two hub cities.
3. See a glowing route, a moving pulse, latency, distance, and hops.
4. Hover or tap a cable to inspect it.
5. Cut a cable or apply a real-world outage scenario.
6. Watch the route heal around the damage — or fail with a clear "no viable path" state.
7. Restore the network.

It must feel alive, fast, and exact — not like a marketing landing page with a decorative globe.

---

## 2. Non-negotiables

- **Real 3D globe** rendered in WebGL. Not a flat map, not a static image, not a video.
- **Client-side only.** Static data files, no backend, no database, no auth, no external API calls at runtime, no API keys.
- **Responsive.** Desktop and mobile are both first-class.
- **Accessible.** Keyboard paths, focus rings, ARIA labels, live announcements, reduced-motion support.
- **Performant.** 60fps desktop, 30fps mobile, first interaction under ~3s on broadband.
- **Original.** Implement from scratch; do not copy the reference's assets or source.
- **Complete.** Every visible control works. Every state is designed.
- **Buildable.** `npm install`, `npm run dev`, and `npm run build` must all succeed with zero TypeScript errors.

---

## 3. Tech stack

Use:

- **React 18 + TypeScript + Vite**
- **three.js** for the globe and data layers (raw three.js is preferred; React Three Fiber is acceptable only if you keep the scene imperative and performant)
- **Zustand** for app state (or `useReducer` if you prefer, but keep it clean)
- **Plain CSS** with CSS custom properties and BEM-ish class names; CSS Modules are fine. Do **not** use Tailwind or a component library.
- **d3-geo** for geographic projections and GeoJSON handling (optional but recommended)
- **earcut** for triangulating land polygons (optional if you use a baked texture)
- **Vitest** for unit tests and **Playwright** for end-to-end smoke tests
- **@fontsource-variable/dm-sans** or a locally bundled DM Sans variable WOFF2

Do **not** use:

- `globe.gl`, `react-globe.gl`, Cesium, Mapbox, Google Maps, or any turnkey globe that hides the rendering.
- A UI kit (MUI, Chakra, shadcn, etc.).
- A backend, serverless function, or third-party API at runtime.
- A giant uncompressed texture that blocks first paint.
- Emoji as UI icons. Use inline SVG icons with consistent 1.4–1.6px strokes.

Deployment target: static hosting (Vercel, Netlify, GitHub Pages, or similar). Include a `README.md` with run and deploy instructions.

---

## 4. Visual language

### 4.1 Palette

Use these exact tokens:

| Token | Value | Use |
|---|---|---|
| `--bg-canvas` | `#0A0B0D` | page / space background |
| `--surface-900` | `#0E1014` | globe ocean, panel base |
| `--surface-850` | `#101217` | elevated surface |
| `--surface-800` | `#161920` | land, hover surface |
| `--surface-750` | `#20242D` | borders, dividers |
| `--border-strong` | `#363C48` | active borders |
| `--text-primary` | `#EEF1F6` | primary text |
| `--text-muted` | `#8E95A2` | secondary text |
| `--blue-600` | `#3C93FF` | deep signal |
| `--blue-400` | `#52B2FF` | primary signal |
| `--blue-300` | `#74CEFF` | sheen / highlight |
| `--red-500` | `#FF4260` | fault |
| `--red-600` | `#D9304E` | fault pressed |
| `--white` | `#FFFFFF` | data core / route pulse |

Use `color-mix()` for tints:
- `--surface-interactive`: 7% white + `#0E1014`
- `--surface-interactive-hover`: 13% white + `#0E1014`
- `--surface-reroute`: 14% `#52B2FF` + `#0E1014`
- `--surface-fault`: 14% `#FF4260` + `#0E1014`
- `--tint-subtle`: 4% white
- `--tint-soft`: 6% white
- `--tint-hover`: 8% white

Rules:
- Blue is **signal**, not decoration. Use it for live routes, interactive highlights, and reroute status.
- Red is **fault only**. Never use red for emphasis or marketing.
- White is **data**. The biggest numbers and the pulse core are white.
- Backgrounds stay near-black. Do not introduce purple gradients, teal glows, or colorful gradients.
- No drop shadows on flat panels; floating cards get a soft, large shadow (`0 24px 80px rgba(0,0,0,.5)`).
- Borders are 1px and low contrast (`rgba(238,241,246,.06)` to `.10`).

### 4.2 Typography

- Family: **DM Sans Variable** (optical sizing), fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- All numbers: `font-variant-numeric: tabular-nums`.
- Scale:
  - `--text-xs`: 12px
  - `--text-sm`: 14px
  - `--text-base`: 16px
  - `--text-md`: 18px
  - `--text-lg`: 24px
  - `--text-xl`: 32px
  - `--text-hero`: 48px
- Tracking: headings `-0.02em`; labels `0.02em`; code chips `0.04em`.
- Wordmark: 24px / 1.05, weight 500, tracking `-0.02em`, three lines.
- Big latency: 48px, weight 400, tracking `-0.02em`; unit 14px muted, baseline-aligned.
- Stats: 32px, weight 400; labels 14px muted.
- Section labels: 12–14px, weight 500, muted.
- Body copy: 14px / 1.45, muted.
- Never use all-caps for long strings; only tiny labels/badges.

### 4.3 Spacing, radii, motion

- Spacing: 4, 8, 12, 16, 20, 24, 32, 48.
- Outer HUD margin: 24px desktop, 16px mobile.
- Radii: 4, 8, 12, 24, 9999.
- Panels/cards: 24px radius. Pills: full radius. Code chips: 8px.
- Durations: 120ms (fast), 180ms (base), 320ms (slow), 900ms (camera), 1600ms (intro).
- Easing: `cubic-bezier(.23, 1, .32, 1)` for reveals; `ease` for hover; `cubic-bezier(.22,.61,.36,1)` for pulse.
- Hover transitions: background/color 180ms; transform 120ms.
- Respect `prefers-reduced-motion`: no intro, no pulse animation, no rolling digits, no camera tween; everything still functional.

### 4.4 Surfaces

- Glass panel: `background: color-mix(in srgb, #EEF1F6 4%, #0E1014)`, `backdrop-filter: blur(18px)`, 1px border `rgba(238,241,246,.07)`.
- Floating card: slightly more opaque (`86%`), 24px radius, strong shadow, 1px border.
- Code chip: blue tint background, blue text, 24px height, 8px radius, 12px/500 text.
- Status badge: fault tone red text on fault surface; neutral muted.
- Buttons:
  - Secondary: `--surface-interactive`, text primary, full radius, height 36–40px.
  - Reroute: `--surface-reroute`, text `--blue-400`.
  - Primary: near-white background, dark text.
  - Ghost: transparent, muted, hover tint.
  - Focus: 2px solid `--blue-400`, offset 2px.
  - Disabled: opacity .4, pointer-events none.

---

## 5. Desktop layout

Target viewport: 1440×900 (also verify 1280×800 and 1920×1080).

```
┌──────────────────────────────────────────────────────────────────────┐
│  Global                                                              │
│  Optical                                        [LON London → TYO Tokyo] │
│  Backbone                                                            │
│                                                                      │
│                                                                      │
│                        [ destination callout ]                       │
│                                                                      │
│                    3D GLOBE (full bleed, cropped)                    │
│                                                                      │
│                                                                      │
│  62.6 ms                                            1,286   714      │
│  206.6 ms RTT · 19,893 km · Outbound                Stations Subsea   │
│  Velocity          105k km/s · 35.0% c              40      18       │
│  [ sparkline ]                                      IXPs  Terrestrial│
│  LON          c/n · 204k km/s          TYO                           │
│  Traceroute  4 hops                                   Outage scenarios│
│  ▸ Pan-European Core Ring          8.2 ms  ✂         7               │
│  ▸ SeaMeWe-5                      73.3 ms  ✂                         │
│  ▸ Southeast Asia–Japan Cable    102.1 ms  ✂                         │
│  ▸ Metro Backhaul                103.3 ms                             │
│                          [ −  +  ↺ ]                                 │
└──────────────────────────────────────────────────────────────────────┘
```

Layer order (z-index):
1. Canvas (`0`)
2. Globe anchors / HTML callouts (`10`)
3. HUD (`20`)
4. Popovers, dialogs, mobile sheet (`30`)
5. Loading / error overlay (`40`)

The HUD container is `position: fixed; inset: 0; pointer-events: none;` and every interactive child re-enables `pointer-events: auto`. The canvas stays full-viewport and interactive.

Exact placements:
- **Wordmark**: top-left, 24px from top/left, width ~150px.
- **Route selector**: top-right, 24px from top/right, height 44px, full-radius pill.
- **Destination callout**: anchored to the destination hub's projected 3D position; clamp inside viewport with 16px padding; flip left/right and up/down as needed.
- **Telemetry**: bottom-left, 24px from bottom/left, width 380px.
- **Network dock**: bottom-right, 24px from bottom/right, width 300px.
- **Camera controls**: bottom-center, 24px from bottom, capsule with three 40px buttons.
- **Cable inspector**: anchored near the hovered/selected cable; width 360px; leader line/dot; clamp.
- **Hover pill**: follows cursor with 12px offset; clamp; hidden over HUD.

Do not put the HUD in normal document flow. Do not let the page scroll on desktop. Use `overflow: hidden` on `body`.

---

## 6. Mobile layout

Target viewport: 390×844 (also verify 360×800 and 430×932).

```
┌──────────────────────────────┐
│  [LON London → TYO Tokyo]    │  ← top pill, 16px margins
│                              │
│                              │
│         3D GLOBE             │  ← fits width, centered
│                              │
│                              │
│                  [ − + ↺ ]   │  ← above sheet
│ ┌──────────────────────────┐ │
│ │ 76.3 ms              ⌃   │ │  ← bottom sheet, collapsed
│ │ 232.1 ms RTT · 19,445 km │ │
│ │ [+25.5 ms Rerouted] [Restore all (31)] │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

Expanded sheet:
- Height ~62vh (max 560px), 24px top radius, same glass surface.
- Header row: live ms, unit, meta, chevron (collapse/expand).
- Status chips row.
- Tabs: **Route** | **Network** (Network shows a badge with active scenario count).
- Route tab: velocity sparkline + traceroute list (scrollable).
- Network tab: 2×2 stats grid + outage scenarios list.
- Drag handle at top; drag to snap between collapsed/expanded; chevron also toggles.
- Safe-area padding at bottom: `padding-bottom: max(16px, env(safe-area-inset-bottom))`.
- The globe dollies out / shifts up slightly when the sheet expands so the route remains visible.
- The floating destination callout is hidden on mobile; destination details live in the sheet header.
- The wordmark is hidden on mobile.
- Camera controls sit above the sheet with 12px gap; they remain visible in both states.
- The endpoint pill becomes the full-width top control; tapping opens a full-screen picker sheet.

Breakpoint: `max-width: 900px` switches to mobile layout. Do not simply scale the desktop HUD down.

---

## 7. The 3D globe

### 7.1 Scene

- `WebGLRenderer` with `antialias: true`, `alpha: false`, `powerPreference: "high-performance"`.
- Cap device pixel ratio at 2 (1.5 on low-power mobile).
- `PerspectiveCamera`, fov 32–36°, near 0.1, far 100.
- Camera distance: desktop ~2.7 globe radii (globe slightly cropped); mobile ~3.6 (globe fully visible above the sheet).
- Background: `#0A0B0D`, no fog.
- No directional “sun” lighting on the globe; it is a data instrument, not a planet render. Use subtle rim/atmosphere light.
- Orbit controls: rotate + zoom, **no pan**. Damping ~0.06. Min distance 1.6, max 5.0. Rotate speed 0.5, zoom speed 0.8. Disable auto-rotate after the intro.

### 7.2 Globe surface

- Sphere radius 1, 256×256 segments (or 192×128 if needed for mobile).
- Ocean: near-black `#0E1014` to `#101217` with a very subtle large-scale noise/vignette. It must read as a dark matte sphere, not a shiny ball.
- Land: `#161920`, slightly lighter than ocean, with subtle relief shading (low-frequency elevation texture or noise normal map). Mountains/deserts should be barely visible — silhouette first, terrain second.
- Coastlines: `#2A303B` at 0.5–1px, low opacity.
- Country borders: `#222833` at 0.5px, opacity ~0.35. Optional admin-1 borders at even lower opacity.
- Graticule: every 15°, `rgba(238,241,246,.04)`, 0.5px. No labels.
- Lakes/rivers: optional, very subtle (`#1A2029`).
- Do not use a satellite/Blue Marble texture. Do not use bright green/brown continents.
- The land must be crisp at the default zoom. Recommended: bake a 4096×2048 (or 8192×4096 if memory allows) equirectangular land mask/albedo at build time from Natural Earth GeoJSON; add a separate line layer for borders. If you triangulate land polygons instead, ensure coastlines stay smooth at high zoom.
- If you cannot fetch Natural Earth data, commit a simplified land polygon set or a generated land mask to the repo. Do not ship a blank globe or a flat rectangle.

### 7.3 Atmosphere and space

- Inner atmosphere: back-side sphere at radius 1.008 with a Fresnel shader (`pow(1 - dot(normal, viewDir), 2.5)`) in `#3C93FF` at low opacity.
- Outer glow: back-side sphere at radius 1.06–1.12, additive, `#52B2FF` at ~0.04–0.08, fading to zero. The top rim should glow blue like the reference.
- Stars: 2,000–3,000 points on a large sphere (radius 8–12), sizes 0.5–1.5px, colors white/blue-white, opacity 0.15–0.8. Subtle twinkle via shader time; no Milky Way photo.
- Optional: 3–5 very faint, slow-moving dust points. Keep it quiet.

### 7.4 Cable layer

Data:
- Each cable has one or more polylines of `[lon, lat]` points.
- Densify each polyline along great-circle arcs (every ~0.4–0.8°) so lines follow the sphere.
- Place vertices at radius 1.002 (above land) and use depth testing so the globe occludes the back side.
- Subsea and terrestrial cables share the same visual language; terrestrial may be slightly thinner/dimmer.

Geometry:
- Build **one merged ribbon mesh** for all cables, not one mesh per cable. Each polyline segment becomes a quad expanded in the vertex shader using the screen-space normal, so lines keep a constant pixel width at any zoom.
- Attributes: `position`, `side` (-1/+1), `along` (0–1 along cable), `cableId` (float or color), `kind` (0 subsea / 1 terrestrial), `severed` (0/1), `progress` (for fault waves).
- Use one draw call for the base cable layer. A second additive draw call can provide the glow.
- If the custom ribbon is too risky, merge all cables into one `LineSegments` geometry at 1px and add a bloom pass; the result must still look like glowing fiber, not a wireframe.

Look:
- Inactive subsea: `#52B2FF` at 35–55% opacity, 1–1.4px.
- Inactive terrestrial: same hue at 25–40% opacity, 0.8–1px.
- Hovered cable: brighten to 100%, 2px, add a soft blue glow.
- Route cable: white core `#FFFFFF` with a blue `#52B2FF` halo, 2.5–3px; non-route cables dim to 25–35%.
- Severed: `#FF4260`, 2px, with a pulsing red glow and a small fault ring at the cut point.
- Do not use rainbow colors, dashes, or arrowheads on inactive cables.

### 7.5 Stations and hubs

- Landing stations: `Points` with a custom shader; 1.2–2px; white-blue; opacity 0.55–0.9. Severed/isolated stations turn red.
- Hub cities: slightly larger points (3–4px) with a soft ring; 40 total. Hubs are the only clickable city endpoints.
- Do not label every station. Labels appear only on hover, for the destination callout, and for the active route endpoints.
- Use a subtle pulse ring on the origin/destination markers (2.5s loop, reduced-motion off).
- Instanced points or one `Points` geometry — not one sprite per station.

### 7.6 Route and pulse

When a route is active:
- Draw the route as a separate ribbon above the cable layer (radius 1.004), white core + blue glow.
- Dim all non-route cables to 25–35%.
- Add a **comet pulse** that travels the route:
  - Outbound: progress 0→1 over ~3.2s (clamp 2.4–5s based on route length).
  - Return: progress 1→0 over the same duration.
  - The head is white, 2.5–3.5px, with a 20–90px blue tail that stretches with speed.
  - The pulse follows the actual polyline, not a straight chord.
  - At the destination, a brief impact flare/ring; then the return leg begins.
  - Loop continuously while the route is active and motion is allowed.
- Displayed live latency: outbound `0 → oneWayMs`, return `rttMs → oneWayMs`. The leg tag switches **Outbound** / **Return**.
- On reroute, the pulse restarts from the origin on the new path after a short 250ms beat.
- On no path, hide the pulse and route layer.

### 7.7 Picking and hover

Preferred: **GPU picking**.
- Render cable IDs and station IDs into an offscreen RGBA target at half resolution.
- On pointer move (throttled to ~30Hz), read the pixel under the cursor and map the color back to an ID.
- Restore the render target and continue.
- This avoids expensive raycasts against thousands of segments.

Acceptable fallback:
- Pre-sample each cable polyline into screen-space points and find the nearest segment within 8px; raycast hub points with a small threshold.
- Cache projected points per frame; do not allocate per pointer move.

Behavior:
- Hovering a cable: brighten it; show a compact pill at the cursor: `Cable name · Subsea` (or `Terrestrial`), plus a red `Fault` badge if severed.
- After ~120ms of hover, open the cable inspector anchored near the cable midpoint. Close it on pointer leave after ~120ms unless pinned by click.
- Clicking a cable pins the inspector and selects the cable. Clicking empty space dismisses.
- Hovering a hub: show a compact callout with city, code, IXP, nets, and latency/distance from the origin; if isolated, show `Isolated` and `No viable path`.
- Clicking a hub sets it as the active endpoint (destination if an origin exists, otherwise origin) and frames the route.
- Cursor: `grab` on the globe, `grabbing` while dragging, `pointer` over cables/hubs/buttons.
- Do not let HUD pointer events pass through to the globe.

### 7.8 Camera behavior

- On load: frame the default London → Tokyo route. Start slightly farther out and ease in over ~1.6s.
- On endpoint change: compute the route midpoint and a bounding sphere; animate the camera to frame the full route with ~15% padding. Use spherical interpolation + quaternion slerp, 900ms, `cubic-bezier(.23,1,.32,1)`.
- On "frame full rerouted path" chip: frame the new route.
- On reset: return to the default framing of the current route (or a global view if no route).
- Zoom buttons: animate camera distance by ±15%; clamp.
- Drag: rotate only. No pan. Wheel/pinch: zoom.
- When a modal/picker/sheet is open, do not rotate the globe accidentally.
- Keep north roughly up; do not allow the globe to flip upside down.
- Optional: a very subtle idle drift (0.01 rad/s) only before the first interaction; disable permanently after any drag.

### 7.9 Loading and intro

Loading screen:
- Full viewport `#0A0B0D`.
- Centered dotted/wireframe globe ~180px, slowly rotating (or static if reduced motion).
- `Loading…` 14px muted below.
- `role="status"` with `aria-label="Loading global optical backbone"`.
- Fade out over 400ms when data + first frame are ready.

Intro (desktop and mobile, unless reduced motion):
- Camera starts at distance ~4.2 and eases to the route framing.
- Cables “ignite” in a wave from the origin, using a bright blue front that fades behind it.
- Atmosphere brightens from 0 to full over ~1.2s.
- HUD elements fade/slide in with a 60ms stagger.
- Total ≤1.8s; any click/keypress skips to the final state.

### 7.10 WebGL fallback

If WebGL is unavailable or context creation fails:
- Do not show a blank screen.
- Show a styled fallback card: “This atlas needs WebGL” + a short explanation + a “Reload” button.
- If feasible, render a static 2D orthographic SVG globe preview behind the card. The HUD may remain visible in a read-only state, but do not fake interactions.

### 7.11 Performance rules

- One draw call for the merged cable layer, one for stations, one for the globe, one for atmosphere, one for stars, one for the route, one for the pulse.
- No per-frame React state updates. The scene exposes an imperative API; React updates only on user actions and discrete state changes.
- Precompute all geometry and color buffers once. Dispose geometries/materials/textures on unmount.
- Cap DPR at 2 (1.5 mobile). Consider rendering at 0.75× on low-end devices and upscaling with CSS.
- Throttle picking to 30Hz; cancel on pointer leave.
- Use `frustumCulled = false` only where necessary; otherwise let three.js cull.
- Avoid `new Vector3()` / object allocation inside the render loop; reuse scratch objects.
- Compress data (gzip/brotli) and cache it. Keep total JSON under ~1.5MB uncompressed.
- Test with 4× CPU throttling in Chrome DevTools; no long task over 200ms after load.
- Target: 60fps at 1440×900 on an M1/integrated GPU; 30fps at 390×844 on a mid-range phone.

---

## 8. Data model and dataset

### 8.1 Types

```ts
export type CableKind = "subsea" | "terrestrial";

export interface Hub {
  id: string;          // "lon"
  code: string;        // "LON"
  name: string;        // "London"
  country: string;     // "United Kingdom"
  ixp: string;         // "LINX LON1"
  ixpNets: number;     // 837
  lat: number;
  lon: number;
}

export interface Cable {
  id: string;
  name: string;
  kind: CableKind;
  lengthKm: number;
  rfs?: string;        // "2025", "2028 Q1"
  owners?: string;     // comma-separated
  polylines: [number, number][][]; // [lon, lat] points
}

export interface GraphNode {
  id: number;
  lat: number;
  lon: number;
  kind: "hub" | "station" | "junction";
  label?: string;
  cityId?: string;
}

export interface GraphEdge {
  u: number;
  v: number;
  cableId: string;
  polyIndex: number;
  distKm: number;
  latencyMs: number;
  kind: CableKind | "metro";
  isPrimaryCable?: boolean;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface Scenario {
  id: string;
  label: string;
  description: string;
  corridor: [number, number][]; // lon/lat polygon
}
```

Route types:

```ts
export interface Hop {
  cableId: string;
  cableName: string;
  kind: CableKind;
  ms: number;          // latency contributed by this hop
  cumulativeMs: number;
  distKm: number;
  canSever: boolean;
}

export interface Route {
  status: "ok" | "isolated";
  fromHub: Hub;
  toHub: Hub;
  oneWayMs: number;
  rttMs: number;
  totalKm: number;
  hops: Hop[];
  cableIds: string[];
  sampledRoute: [number, number][];
}
```

### 8.2 Scale

Aim for visual density similar to the reference:

- **40 hub cities** (the endpoint picker).
- **600–800 cables**: ~700 subsea, ~18 terrestrial. Extra cables may be decorative, but the route graph must only use edges that connect real stations/hubs.
- **1,200–1,900 landing stations** along the cables.
- **5,000–6,000 graph nodes** and **12,000–15,000 directed edges**.
- Keep the total data under ~1.5MB uncompressed; use rounded coordinates (4 decimals) and short property names if needed.

The exact counts do not have to match the reference. They must be derived from the dataset, displayed consistently, and update when links are severed.

### 8.3 Seed hubs

Use this table as the 40 hub cities. Add `id` as the lowercase code. Coordinates are approximate; refine if desired.

```csv
code,name,country,ixp,nets,lat,lon
LON,London,United Kingdom,LINX LON1,837,51.507,-0.128
FRA,Frankfurt,Germany,DE-CIX Frankfurt,1022,50.110,8.682
AMS,Amsterdam,Netherlands,AMS-IX,900,52.367,4.904
PAR,Paris,France,France-IX Paris,450,48.856,2.352
MRS,Marseille,France,France-IX Marseille,220,43.296,5.369
LIS,Lisbon,Portugal,GigaPIX Lisbon,150,38.722,-9.139
MAD,Madrid,Spain,ESpanix,180,40.416,-3.703
MIL,Milan,Italy,MIX Milan,250,45.464,9.190
STO,Stockholm,Sweden,STHIX,300,59.329,18.068
HEL,Helsinki,Finland,FICIX,200,60.169,24.938
WAW,Warsaw,Poland,PLIX,250,52.229,21.011
IST,Istanbul,Türkiye,IST-IX,200,41.008,28.978
DXB,Dubai,United Arab Emirates,UAE-IX,200,25.204,55.270
BOM,Mumbai,India,Mumbai IX,300,19.076,72.877
MAA,Chennai,India,Chennai IX,150,13.083,80.270
SIN,Singapore,Singapore,SGIX,500,1.352,103.820
HKG,Hong Kong,Hong Kong,HKIX,400,22.319,114.169
TYO,Tokyo,Japan,BBIX Tokyo,355,35.676,139.650
OSA,Osaka,Japan,JPIX Osaka,200,34.694,135.502
SEL,Seoul,South Korea,KINX,250,37.567,126.978
TPE,Taipei,Taiwan,TWIX,150,25.033,121.565
SYD,Sydney,Australia,IX Australia,300,-33.869,151.209
MEL,Melbourne,Australia,VICIX,150,-37.814,144.963
PER,Perth,Australia,IX Australia Perth,80,-31.953,115.857
AKL,Auckland,New Zealand,APE,80,-36.848,174.763
JNB,Johannesburg,South Africa,NAP Africa,150,-26.204,28.047
CPT,Cape Town,South Africa,CINX,100,-33.925,18.424
NBO,Nairobi,Kenya,KIXP,80,-1.292,36.822
LOS,Lagos,Nigeria,IXPN,80,6.524,3.379
CAI,Cairo,Egypt,Cairo IX,100,30.044,31.235
NYC,New York,United States,DE-CIX NY,500,40.713,-74.006
ASH,Ashburn,United States,Equinix Ashburn,600,39.043,-77.487
CHI,Chicago,United States,Equinix Chicago,300,41.878,-87.630
DFW,Dallas,United States,DE-CIX Dallas,200,32.777,-96.797
LAX,Los Angeles,United States,Any2LA,400,34.052,-118.244
SEA,Seattle,United States,SIX,250,47.606,-122.332
MIA,Miami,United States,NOTA,200,25.762,-80.192
SAO,São Paulo,Brazil,IX.br São Paulo,700,-23.551,-46.633
BOG,Bogotá,Colombia,IXP Colombia,100,4.711,-74.072
MEX,Mexico City,Mexico,Mexico IX,150,19.433,-99.133
```

### 8.4 Seed cables

Author realistic polylines. These examples are illustrative; refine them to avoid land crossings.

```json
[
  {
    "id": "atlantis-1",
    "name": "Atlantis-1",
    "kind": "subsea",
    "lengthKm": 6000,
    "rfs": "2025",
    "owners": "Atlas Telecom, Meridian",
    "polylines": [[
      [-74.006, 40.713], [-70.0, 41.0], [-60.0, 42.0], [-50.0, 45.0],
      [-40.0, 48.0], [-30.0, 50.0], [-20.0, 51.0], [-10.0, 51.0], [-0.128, 51.507]
    ]]
  },
  {
    "id": "med-gateway",
    "name": "Mediterranean Gateway",
    "kind": "subsea",
    "lengthKm": 5000,
    "rfs": "2024",
    "owners": "Mare Nostrum Consortium",
    "polylines": [[
      [5.369, 43.296], [8.0, 42.0], [12.0, 40.0], [18.0, 37.0],
      [24.0, 34.0], [30.0, 32.0], [32.5, 31.2], [35.0, 29.0],
      [40.0, 27.0], [45.0, 26.0], [50.0, 25.5], [55.270, 25.204]
    ]]
  },
  {
    "id": "suez-passage",
    "name": "Suez Passage",
    "kind": "subsea",
    "lengthKm": 4300,
    "rfs": "2023",
    "owners": "Red Sea Cable Co.",
    "polylines": [[
      [32.55, 29.9], [33.0, 27.0], [35.0, 22.0], [38.0, 17.0],
      [42.0, 14.0], [45.0, 12.0], [50.0, 15.0], [55.0, 19.0],
      [60.0, 21.0], [65.0, 22.0], [70.0, 23.0], [72.877, 19.076]
    ]]
  },
  {
    "id": "strait-link",
    "name": "Strait Link",
    "kind": "subsea",
    "lengthKm": 2600,
    "rfs": "2026",
    "owners": "Sunda Strait Partners",
    "polylines": [[
      [103.820, 1.352], [105.0, 3.0], [108.0, 6.0], [112.0, 10.0],
      [115.0, 14.0], [118.0, 18.0], [120.0, 21.0], [114.169, 22.319]
    ]]
  },
  {
    "id": "pacific-dawn",
    "name": "Pacific Dawn",
    "kind": "subsea",
    "lengthKm": 9000,
    "rfs": "2027",
    "owners": "Pacific Light Holdings",
    "polylines": [[
      [139.650, 35.676], [145.0, 38.0], [155.0, 40.0], [165.0, 42.0],
      [180.0, 44.0], [-170.0, 46.0], [-160.0, 47.0], [-150.0, 46.0],
      [-140.0, 44.0], [-130.0, 42.0], [-118.244, 34.052]
    ]]
  },
  {
    "id": "cape-route",
    "name": "Cape Route",
    "kind": "subsea",
    "lengthKm": 8500,
    "rfs": "2022",
    "owners": "South Atlantic Fiber",
    "polylines": [[
      [-9.139, 38.722], [-12.0, 30.0], [-14.0, 20.0], [-16.0, 10.0],
      [-17.0, 0.0], [-15.0, -10.0], [-12.0, -20.0], [-5.0, -30.0],
      [5.0, -35.0], [15.0, -34.0], [18.424, -33.925]
    ]]
  }
]
```

### 8.5 Corridors to build out

Create 3–8 cables per corridor (with slight offsets and different landing stations), plus regional spurs. Keep names plausible and original.

```
LON–NYC, LON–ASH, LON–MIA, LON–LIS, LON–MRS, LON–AMS, LON–FRA
FRA–AMS, FRA–PAR, FRA–MIL, FRA–WAW, WAW–STO, STO–HEL
IST–WAW, IST–CAI, CAI–DXB, DXB–BOM, BOM–MAA, MAA–SIN
SIN–HKG, HKG–TYO, TYO–OSA, TYO–SEL, TYO–LAX, TYO–SEA
LAX–SYD, SYD–MEL, SYD–AKL, SIN–SYD, SIN–PER, PER–SYD
JNB–CPT, JNB–NBO, NBO–MRS, LOS–LIS, LOS–JNB
SAO–LIS, SAO–MIA, BOG–MIA, MEX–LAX
NYC–CHI, CHI–DFW, DFW–LAX, LAX–SEA, ASH–NYC, ASH–MIA
SIN–DXB, SIN–TPE, TPE–TYO, CAI–IST, MRS–MIL, PAR–AMS
```

Subsea paths must follow the sea. Use these chokepoints when authoring polylines:

```
Gibraltar (5.6, 35.9) · English Channel (1.5, 50.5) · Suez (32.5, 29.9)
Bab el-Mandeb (43.3, 12.6) · Hormuz (56.5, 26.5) · Malacca (100.5, 2.5)
Luzon Strait (121.0, 21.0) · Sunda (105.0, -6.0) · Torres (142.0, -10.0)
Panama (79.5, 9.0) · Cape of Good Hope (18.5, -34.5) · Cape Horn (-67.0, -56.0)
Otranto (18.5, 40.0) · Messina (15.6, 38.2) · Bosphorus (29.0, 41.1)
Danish Straits (12.5, 55.5) · Florida Straits (-80.0, 25.0)
Yucatan Channel (-85.0, 21.5) · Sea of Japan (132.0, 40.0)
East China Sea (125.0, 30.0) · Andaman (95.0, 10.0)
Mozambique Channel (41.0, -18.0) · Gulf of Aden (48.0, 13.0)
Aegean (25.0, 37.0) · Ionian (19.0, 37.0) · Tyrrhenian (12.0, 39.0)
Bay of Biscay (-8.0, 45.0) · North Sea (3.0, 56.0) · Norwegian Sea (2.0, 64.0)
```

Generation rules:
- Deterministic seed (e.g., `mulberry32(20261129)`) so builds are reproducible.
- Each cable gets a stable ID, name, kind, length, RFS, owners, and 1–3 polylines.
- Split each polyline into graph edges at vertices. Add landing stations every ~150–400km along subsea cables, with labels like "Cork, Ireland" or "Shore Terminal".
- Connect each cable endpoint to the nearest hub within 60km with a short metro edge (0.1–0.5ms). Connect nearby stations/junctions within 25km.
- Add 18 terrestrial cables as regional backbones (e.g., European Core Ring, Scandinavian Mesh, Anatolian Bridge, US East Mesh, US West Mesh, Brazilian Coast, Indian Interior, Australian East Coast, South African Mesh).
- Optionally validate subsea polylines against a land mask: if a sample falls on land more than 2° from an endpoint, nudge it toward the nearest chokepoint. Do not let cables visibly cut across continents.
- Keep decorative cables out of the route graph if they do not connect to hubs; they still render.
- Commit the generated data to `public/data/` so runtime is static. Include `scripts/generate-data.ts` and a `npm run data` script.

### 8.6 Outage scenarios

Define seven corridor polygons. At load, intersect each cable polyline with the polygon (segment-polygon intersection). Store the matching cable IDs. Do not hardcode counts; display the computed count. Tune the polygons so each scenario severs roughly 15–75 cables.

| id | label | description | corridor polygon (lon, lat) |
|---|---|---|---|
| `red-sea` | Red Sea Cut | Severs Suez, Red Sea, and Gulf of Aden corridors | `[[32,30],[44,30],[44,12],[32,12]]` |
| `transatlantic` | Transatlantic Blackout | Severs Europe ↔ North America subsea links | `[[-75,60],[-5,60],[-5,35],[-75,35]]` |
| `malacca-luzon` | Luzon & Malacca Cut | Severs Malacca and Luzon Strait cables | `[[95,25],[125,25],[125,-5],[95,-5]]` |
| `transpacific` | Transpacific Cut | Severs Americas ↔ East Asia crossings (split at dateline) | `[[140,55],[180,55],[180,20],[140,20]]` + `[[-180,55],[-130,55],[-130,20],[-180,20]]` |
| `panama-caribbean` | Panama & Caribbean | Severs North ↔ South America crossings | `[[-90,25],[-60,25],[-60,5],[-90,5]]` |
| `english-channel` | English Channel Cut | Severs UK ↔ Europe and Channel approaches | `[[-6,52],[3,52],[3,48],[-6,48]]` |
| `cape-hope` | Cape of Good Hope | Severs Europe ↔ Asia via the Cape | `[[10,-40],[30,-40],[30,-20],[10,-20]]` |

Scenario behavior:
- Clicking a row toggles the scenario on/off.
- Applying a scenario severs all matching cables, with a short staggered red wave along each cable (20–40ms apart, max 600ms total).
- The menu row shows `31 cables` when inactive and `31 cut` when active; active rows get a red left border and a red count.
- The section header shows a red `1 active` badge when any scenario is active.
- Multiple scenarios can be active at once; the badge shows the count.
- Removing a scenario repairs only the cables that are not also severed by another active scenario or manually severed. Track sources: `scenarioIds`, `manualSeveredIds`, and derive the union.
- "Restore all (N)" clears all manual and scenario severing.

### 8.7 Loading

- Fetch `hubs.json`, `cables.json`, `graph.json`, `scenarios.json` in parallel (and optional land mesh/texture).
- Use `AbortController`; handle non-200 with a visible error card.
- Validate required fields; if a cable references a missing endpoint, log a warning and skip it rather than crashing.
- Cache parsed data in memory. Do not refetch on state changes.
- Show the loading screen until data + first rendered frame are ready.
- If data loading fails: centered card "Unable to load the atlas" + the error + "Reload" button.

---

## 9. Routing engine

### 9.1 Graph construction

- Nodes: hubs + landing stations + junctions. Each has lat/lon and an ID.
- Edges are **directed**; add both directions for each physical segment unless the data says otherwise.
- For each cable polyline segment between consecutive vertices:
  - `distKm = haversine(a, b)`
  - `latencyMs = (distKm / 204.19) * 1.055 + overheadMs`
  - `overheadMs = 0.06–0.18` (higher for short metro segments) to create realistic per-segment speed variation.
  - The 5.5% factor represents routing, switching, and termination overhead. Keep the `c/n · 204k km/s` readout as the physical fiber reference; the extra 5.5% is why a London–Tokyo route lands near 206ms RTT instead of ~195ms.
- Connect cable endpoints to the nearest hub within 60km with a metro edge:
  - `distKm` = actual distance, `latencyMs = distKm / 200 + 0.05`.
- Connect stations within 25km of each other with a junction edge (0.05–0.15ms) so the graph is connected at landings.
- De-duplicate edges; keep the lowest-latency edge between the same pair for routing, but retain all cable IDs for display.

### 9.2 Shortest path

- Dijkstra with a binary heap.
- Weight = `latencyMs`; tie-break by fewer hops, then lower distance.
- Exclude edges whose `cableId` is in the severed set.
- Compute on demand when origin/destination/severed set changes; cache by a key like `${from}|${to}|${severedHash}`.
- For 5–6k nodes and 12–15k edges, a route should compute in <20ms on a laptop. If it is slower, move it to a Web Worker or precompute a hub-to-hub matrix for the 40 hubs and re-run only when the severed set changes.

### 9.3 Route metrics

- `totalKm` = sum of edge `distKm`.
- `oneWayMs` = sum of edge `latencyMs`.
- `rttMs` = `oneWayMs * 2`.
- `hops` = group consecutive edges by `cableId`:
  - `ms` = sum of latency for that cable's edges.
  - `cumulativeMs` = running sum.
  - `canSever` = true if the cable is a real cable (not a metro/junction edge).
- `sampledRoute` = concatenated `[lon, lat]` points along the chosen edges, de-duplicated, for drawing.
- `effectiveVelocityKmS` = `totalKm / (oneWayMs / 1000)`.
- `percentC` = `effectiveVelocityKmS / 299792.458 * 100`.
- Display `c/n · 204k km/s` as the physical reference line, not as the route's average.

Tuning target: London → Tokyo should land around **200–210ms RTT** and **19,000–20,000km**, with 4–6 hops. Adjust path choice and overhead to hit that range; do not hardcode the display.

### 9.4 Baseline and reroute

- On load or endpoint change, compute a **baseline route** with no severed cables.
- When the severed set changes, compute the **current route** excluding severed cables.
- If the current route exists and differs from baseline:
  - Show a blue chip `+25.5 ms · Rerouted` (delta = current oneWay − baseline oneWay; hide the number if <0.05ms).
  - Clicking the chip frames the full rerouted path.
  - Show a `Fault` summary row at the top of the traceroute: `Cable name +N` and `Fault`.
  - Draw the new route; keep the baseline route as a faint dashed ghost only if it helps comprehension (optional).
- If no path:
  - `status: "isolated"`.
  - Telemetry headline: `No viable path`.
  - Meta: `N cables severed · restore links to re-establish optical path`, or `No backbone link · select another endpoint` when nothing is severed.
  - Hide the route/pulse.
  - Destination callout: `Isolated` + `No viable path`.
  - Stats still show severed/isolated deltas.
- If origin === destination: prevent it. Show an inline message `Choose a different hub` in the picker and keep it open.

### 9.5 Edge cases

- Missing graph node for a hub: treat as isolated; do not crash.
- Cable with zero-length or one-point polyline: skip it in routing, keep it out of the visual layer.
- Duplicate cable IDs: log and de-duplicate.
- Dateline crossing: unwrap longitudes for distance/geometry; do not draw a line across the whole globe.
- Antimeridian polygons for the Transpacific scenario: split into two corridors and union the cable sets.
- Severing a cable that is not on the current route: stats still update, but the route may not change. Do not show a reroute chip if the latency is unchanged.
- Repairing a cable: recompute; if the route returns to baseline, hide the reroute chip.
- Rapid toggling: debounce recomputation by ~50ms; cancel stale calculations.

---

## 10. UI components

Build these as reusable components. Every visible control must have a working state.

### 10.1 Wordmark

- Three lines: `Global` / `Optical` / `Backbone`.
- 24px, weight 500, line-height 1.05, tracking `-0.02em`, white.
- Top-left, 24px margin. No logo mark, no gradient.
- Hidden below 900px.
- `aria-label="Global Optical Backbone"` on the heading; the visual lines can be `aria-hidden`.

### 10.2 Route selector

- Top-right pill, height 44px, full radius, glass surface.
- Contents: `LON` (14px/600 white), `London` (14px muted), arrow icon (muted), `TYO` (14px/600 white), `Tokyo` (14px muted).
- Two buttons inside the pill (origin and destination) with `aria-label="Origin: London (LON)"` / `"Destination: Tokyo (TYO)"`.
- Clicking either opens the hub picker anchored below the pill, right-aligned.
- A small swap affordance is optional; if added, it must actually swap endpoints and update the route.
- On mobile, the pill is full-width with 16px margins and 44px height; tapping opens a full-screen picker sheet.

### 10.3 Hub picker

- Width 400px desktop; max-height 420px; 24px radius; glass card; shadow.
- Header: search input with a magnifier icon, placeholder `Search origin — city, country, IXP` or `Search destination — city, country, IXP`; `Esc` key hint on the right.
- Quick presets row: `LON → TYO`, `NYC → SIN`, `FRA → SYD`, `SAO → TYO`. Each is a small chip; clicking sets both endpoints and closes.
- List of hubs:
  - Code chip (e.g., `LON`) on the left, blue tint.
  - City name, 14px white.
  - Right side: IXP name, 12px muted; check icon for the currently selected hub.
  - 40px row height; hover background `--tint-hover`; selected row subtle blue tint.
- Search matches name, country, code, and IXP; accent-insensitive and case-insensitive. Rank exact code, then code prefix, then name prefix, then substring.
- Max 8 results; scroll if more.
- Empty state: `No matching hubs` (14px white) + `Try a city, country, IATA code, or IXP` (12px muted).
- Keyboard: `ArrowDown`/`ArrowUp` move the active option, `Enter` selects, `Esc` closes. Use `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; listbox options with `aria-selected`.
- Clicking outside closes; focus returns to the trigger.
- Do not allow the same hub for both endpoints; show `Choose a different hub` inline.

### 10.4 Destination callout

- Floats near the destination hub's projected position; 16px viewport padding; flips left/right/up/down to stay visible.
- 24px radius; dark glass; 1px border; soft shadow.
- Contents:
  - City name, 16px/600 white.
  - Code chip (`TYO`) on the right.
  - Subline: `BBIX Tokyo · 355 nets` (or country if no IXP), 12px muted.
  - Big `rttMs` (32px) + `ms` (12px muted); `rerouted` badge if the route is rerouted.
  - Distance `19,893 km` (12px muted) on the right.
  - If isolated: `Isolated` in red + `No viable path` in muted.
- Hide when a picker/modal/cable inspector is open, or when the destination is behind the globe.
- On mobile, hide the floating callout; show the same info in the sheet header.

### 10.5 Telemetry panel

- Bottom-left, width 380px; no card background on desktop (it floats over the globe), but use a subtle gradient/backdrop for legibility if needed.
- **Latency block**:
  - Big number 48px, white, tabular; animated rolling digits on change.
  - `ms` unit 14px muted, baseline aligned.
  - Meta line 12px muted: `206.6 ms RTT · 19,893 km · Outbound` (leg tag swaps to `Return` with a small direction arrow).
  - On isolated: `No viable path` (48px) + `N cables severed · restore links to re-establish optical path` or `No backbone link · select another endpoint`.
- **Status chips** (only when relevant):
  - `+25.5 ms · Rerouted` (blue reroute chip); click frames the full rerouted path.
  - `Restore all (31)` (secondary chip); click repairs all.
- **Velocity spark** (see 10.6).
- **Traceroute** (see 10.7).
- Keep the panel within 380px; no horizontal scroll. Truncate cable names with ellipsis.

### 10.6 Velocity spark

- Width ~320px, height 52px, plus a 14px axis row.
- Header: `Velocity` (12px muted) on the left; `105k km/s · 35.0% c` on the right (12px, tabular; fault tone red when isolated).
- SVG:
  - 3 horizontal grid lines at 25/50/75% opacity 0.06.
  - Area fill gradient from blue 18% to transparent.
  - Smooth line (Catmull-Rom → cubic Bézier) of per-segment effective velocity.
  - A moving cursor line + dot at the current pulse position.
  - A soft glow around the cursor (SVG filter or a second stroke).
  - Optional baseline ghost line (dashed, muted) when rerouted.
- Axis labels: origin code left, `c/n · 204k km/s` center, destination code right; 12px muted.
- On isolated: flat line at 0, label `0 km/s` and `Isolated`; no cursor.
- Reduced motion: no cursor animation; static line.

### 10.7 Traceroute

- Header: `Traceroute` (16px/500 white) + `4 hops` badge (12px muted, tile) + chevron; click toggles collapse.
- Fault summary row (if any) at the top:
  - Red left bar, fault icon, `SeaMeWe-5 +30` (truncated), right label `Fault`.
  - Clicking focuses the fault cable and opens its inspector.
- Hop rows (40px height):
  - Left icon: waveform for subsea, small circle for metro/terrestrial.
  - Cable name, 14px white, truncated at ~28 characters with ellipsis.
  - Right: per-hop ms, 12px muted, tabular.
  - Scissors button (ghost icon, 28px) on the right; `aria-label="Sever {cable name}"`; clicking severs that cable.
  - Hover: subtle background; active hop (pulse position) gets a blue left bar and blue tint.
  - Clicking the row selects the cable, frames it, and opens the inspector.
- Max height 240px; scroll; fade masks top/bottom; custom thin scrollbar.
- If no hops: `No backbone link` muted row.
- On mobile, max height 200px; same behavior.

### 10.8 Cable inspector

- 360px wide; anchored near the cable midpoint with a leader dot/line; 24px radius; dark glass; strong shadow.
- Header: cable name (18px/600), close button (28px ghost), status row:
  - `Operational` (white/blue) or `Severed` (red).
  - `· Subsea` or `· Terrestrial`.
  - `· RFS 2025` if available.
- Stats row (three columns, dividers):
  - `6,000 km` / `Length`
  - `31.0 ms` / `One-way` (use the same 5.5%-overhead latency model as routing)
  - `12` / `Stations`
- Length distribution:
  - 320×48 SVG histogram of lengths for all cables of the same kind; this cable marked with a white/blue vertical line and dot.
  - Muted blue bars, 2px gap; label `Length distribution` in 12px muted; hide if fewer than 3 peers.
- Action button: full-width secondary, height 40px:
  - `Sever Cable` (red text) when operational.
  - `Repair Cable` (blue text) when severed.
  - Clicking updates the global severed set and recomputes the route.
- Close on X, outside click, or Esc. On mobile, render as a bottom sheet/dialog with a backdrop; focus trap.
- `aria-label="Inspecting {cable name}"`; `role="dialog"` when modal.

### 10.9 Network dock

- Bottom-right, width 300px; no card background on desktop; stats float over the globe.
- **Stats grid** 2×2:
  - `1,286` / `Stations`
  - `714` / `Subsea`
  - `40` / `IXPs`
  - `18` / `Terrestrial`
  - Numbers 32px white, tabular; labels 14px muted.
  - Dividers 1px `rgba(255,255,255,.08)`.
  - When a layer is severed/isolated, show a red `-51` delta next to the number (12px, red), and animate it in.
  - Hover a stat: highlight that layer on the globe and dim the others; leave to restore.
  - Click a stat: pin the filter (dim the other layers; the active route always stays visible); `aria-pressed`; click again to unpin. Pinned state gets a subtle blue border/background.
- **Outage scenarios**:
  - Header row: `Outage scenarios` (14px/500 white), count badge (`7`, 24px tile), chevron; click toggles.
  - Section badge: red `1 active` when any scenario is active.
  - Rows 40px: lightning icon (blue when inactive, red when active), label 14px white, right meta `31 cables` (muted) or `31 cut` (red); active row red left border.
  - Clicking a row toggles the scenario.
  - Max height 296px; scroll.
  - The menu is a popover anchored above the stats on desktop, not a separate page.
- On mobile, the stats + scenarios move into the Network tab of the bottom sheet.

### 10.10 Camera controls

- Bottom-center capsule, three 40px icon buttons: `−` (Zoom out), `+` (Zoom in), `↺` (Reset camera view).
- Background `--surface-interactive`, blur, full radius, 1px border.
- Hover background `--surface-interactive-hover`; active pressed; focus ring.
- Labels via `aria-label` and `title`.
- On mobile, position above the bottom sheet with 12px gap; keep visible when the sheet expands.

### 10.11 Mobile sheet

- Collapsed height ~150px; expanded ~62vh (max 560px); 24px top radius; glass surface; border-top.
- Drag handle: 36×4px rounded bar, muted, centered at top; pointer drag with snap; chevron button also toggles.
- Header:
  - Big live ms (32px) + `ms` unit; meta `232.1 ms RTT · 19,445 km · Outbound` (12px muted).
  - Chevron button `Expand details` / `Collapse details`.
  - Status chips row (reroute + restore) when relevant.
- Tabs: `Route` / `Network`; 32px height pills; active tab uses `--surface-interactive` with white text; inactive is transparent/muted.
- Route tab: velocity spark + traceroute.
- Network tab: stats grid + outage scenarios.
- Content scrolls inside the sheet; the globe remains visible above.
- When expanded, the camera dollies out slightly so the route stays in view.
- Safe-area bottom padding.
- Focus trap when a picker/dialog is open; the sheet itself is not modal.

### 10.12 Loading, error, and empty states

- Loading screen as described in 7.9.
- Error boundary: centered card, title `Global Optical Backbone`, message `Renderer encountered an unexpected error: {message}`, button `Reload view`.
- Data error: `Unable to load the atlas` + error message + `Reload`.
- No WebGL: `This atlas needs WebGL` + explanation + `Reload`.
- Empty search: `No matching hubs` + hint.
- No route: `No viable path` + reason.
- No hops: `No backbone link`.
- All error/empty states must be styled, not browser defaults.

### 10.13 UI primitives

Build small primitives to keep consistency:
- `Button` variants: `secondary`, `reroute`, `primary`, `ghost`; sizes `xs` (28px), `sm` (36px), `md` (40px); icon-only support; full-width.
- `Badge`: tile, kbd, status; tones neutral/fault/subsea.
- `Chip`: 32px pill, subtle tint, hover.
- `Surface`: card, pill, capsule.
- `Icon`: inline SVG set for arrow, search, check, chevron, close, minus, plus, reset, scissors, waveform, lightning, fault, external, swap.
- `VisuallyHidden` for screen-reader text.
- `Tooltip` only if needed; do not add tooltips for every control.

---

## 11. Interaction specification

### 11.1 Initial state

- Load with **London (LON) → Tokyo (TYO)** selected.
- Compute the baseline route and frame it.
- Start the pulse after the intro.
- Default telemetry should show ~200–210ms RTT, ~19,000–20,000km, 4–6 hops.
- Destination callout visible near Tokyo.
- No scenario active; no cables severed.

### 11.2 Pointer

- Drag on globe: rotate.
- Wheel/trackpad: zoom.
- Hover cable: brighten + pill; after 120ms, inspector.
- Click cable: pin inspector; select cable.
- Hover hub: callout.
- Click hub: set endpoint; close pickers; frame route.
- Click empty globe: dismiss inspector/pickers.
- Hover stat: highlight layer; click: pin filter.
- Hover scenario row: highlight affected cables on the globe (red tint) without severing; click: apply.
- Hover traceroute row: highlight that cable; click: select/focus.
- Scissors: sever that cable immediately (no confirm; it is reversible).
- `Restore all`: repair all; no confirm.
- Buttons have hover/active/focus states; no dead zones.

### 11.3 Keyboard

- `Tab` order: wordmark (not focusable) → route origin → route destination → camera controls → telemetry actions → traceroute → stats → scenarios.
- `Enter`/`Space` activate buttons.
- `Esc` closes the topmost popover/dialog and returns focus.
- In the hub picker: `ArrowUp`/`ArrowDown` navigate, `Enter` selects, `Esc` closes, typing filters.
- `+`/`-` zoom? Optional; do not conflict with browser zoom. Skip.
- All interactive elements have visible focus rings.
- The canvas is focusable (`tabIndex=0`) with an `aria-label`; arrow keys rotate, `+`/`-` zoom if implemented. If not implemented, do not make it focusable.

### 11.4 Touch

- One-finger drag rotates; two-finger pinch zooms.
- Tap cable: inspector; tap hub: endpoint; tap empty: dismiss.
- Bottom sheet drag/chevron; tabs.
- Touch targets ≥44px.
- No hover-only information on mobile; cable inspector opens on tap.

### 11.5 State transitions

- Endpoint change → recompute baseline + current route → update telemetry → camera frame → pulse restart.
- Sever cable → update severed set → recompute current route → update stats/deltas → update traceroute → show reroute chip if changed → red wave on cable.
- Apply scenario → add scenario ID → sever matching cables → same as above → menu active state.
- Remove scenario → remove scenario ID → repair cables not severed by other sources → recompute.
- Restore all → clear manual + scenarios → repair all → recompute → hide chips.
- Repair cable → remove from severed set → recompute.
- Hover cable → highlight; leave → unhighlight.
- Open picker → pause globe rotation; close → resume.
- Open mobile sheet → camera dolly out; collapse → dolly in.

### 11.6 Copy deck

Use these strings exactly (or very close):

**Route selector**
- `Origin`
- `Destination`
- `Select origin hub`
- `Select destination hub`
- `Search origin — city, country, IXP`
- `Search destination — city, country, IXP`
- `Search city, country, code, or IXP`
- `No matching hubs`
- `Try a city, country, IATA code, or IXP`
- `Origin hub suggestions`
- `Destination hub suggestions`
- `Choose a different hub`

**Telemetry**
- `No viable path`
- `No backbone link`
- `select another endpoint`
- `ms`
- `ms RTT`
- `km`
- `Outbound`
- `Return`
- `Velocity`
- `c/n`
- `204k km/s`
- `Traceroute`
- `hops`
- `Fault`
- `Severed`
- `Operational`
- `Rerouted`
- `Restore all`
- `cable severed` / `cables severed`
- `restore links to re-establish optical path`

**Cable inspector**
- `Length`
- `One-way`
- `Station` / `Stations`
- `RFS`
- `Subsea`
- `Terrestrial`
- `Sever Cable`
- `Repair Cable`
- `Close cable inspector`
- `Length distribution`

**Network**
- `Stations`
- `Subsea`
- `IXPs`
- `Terrestrial`
- `Outage scenarios`
- `active`
- `cables`
- `cut`

**Scenarios**
- `Red Sea Cut`
- `Transatlantic Blackout`
- `Luzon & Malacca Cut`
- `Transpacific Cut`
- `Panama & Caribbean`
- `English Channel Cut`
- `Cape of Good Hope`

**Camera**
- `Zoom in`
- `Zoom out`
- `Reset camera view`

**Loading / errors**
- `Loading…`
- `Loading global optical backbone`
- `Renderer encountered an unexpected error`
- `Reload view`
- `Unable to load the atlas`
- `This atlas needs WebGL`

**Mobile**
- `Route`
- `Network`
- `Expand details`
- `Collapse details`

---

## 12. Accessibility

- Canvas: `role="img"` + `aria-label="Interactive 3D submarine and terrestrial optical fiber globe"`. Provide a visually hidden live summary of the current route and network state.
- Live region (`aria-live="polite"`): announce route changes, e.g. `Route London to Tokyo. 206.6 milliseconds round trip. 19,893 kilometers. 4 hops.` and `Red Sea Cut applied. 31 cables severed. Route rerouted, plus 25.5 milliseconds.`
- Buttons: real `<button>` elements; `aria-label` for icon-only controls; `aria-pressed` for toggles/filters; `aria-expanded` for collapsibles.
- Popovers/dialogs: `role="dialog"`, `aria-modal="true"` when modal, labelled by a heading; focus trap; return focus to the trigger; `Esc` closes.
- Search: combobox/listbox semantics as described.
- Focus visible: 2px `#52B2FF` outline, 2px offset; never remove outlines without a replacement.
- Color contrast: primary text ≥ 7:1; muted text ≥ 4.5:1; red/blue status text ≥ 4.5:1 on their surfaces.
- Do not rely on color alone: fault has text `Fault`/`Severed`, reroute has text, stats deltas have `-` and labels.
- Reduced motion: disable intro, pulse, camera tween, rolling digits, twinkle, and fault waves; keep instant state updates and static route lines.
- Touch targets ≥ 44×44px on coarse pointers; visual size can be smaller with an invisible hit area.
- The mobile sheet is not a modal; the picker/dialog is. Do not trap focus in the sheet.
- Respect `prefers-contrast: more` if feasible: increase border/text contrast.

---

## 13. Performance budget

- First contentful paint < 1.5s; interactive globe < 3s on broadband.
- JS bundle: keep the initial route under ~350KB gzipped; lazy-load the scene if needed.
- Data: < 1.5MB uncompressed total; gzip/brotli on the server.
- Textures: 4096×2048 max for land (8MB GPU); avoid multiple 8K textures.
- Draw calls: < 20 total; ideally < 12.
- Triangles: < 500k; cables are ribbons, not tubes.
- 60fps desktop / 30fps mobile; no frame over 33ms during idle rotation.
- No per-frame allocations in the render loop; reuse vectors/matrices.
- Throttle expensive work (picking, route recompute) and debounce rapid input.
- Dispose all GPU resources on unmount; no WebGL context leaks.
- Test with 4× CPU throttle and a mid-range mobile emulation; check memory over 5 minutes.
- Avoid layout thrash: update HTML anchors with transforms, not top/left; batch reads/writes.
- Use `content-visibility`/`will-change` sparingly; do not promote every layer.

---

## 14. Testing and verification

### 14.1 Unit tests (Vitest)

- Haversine distance for known city pairs (tolerance).
- Dijkstra returns the expected path on a small fixture; respects severed edges; tie-breaks deterministically.
- Route metrics: one-way, RTT, total km, hop grouping, cumulative ms.
- Scenario intersection: a cable crossing the Red Sea corridor is included; a cable outside is not.
- Formatting: `19,893`, `206.6`, `35.0%`, `1,286`.
- Dateline handling: a polyline crossing 180° does not produce a globe-spanning segment.

### 14.2 End-to-end (Playwright)

- Load: loading screen disappears; globe canvas exists; default route shows London/Tokyo.
- Picker: open origin, search `frank`, select Frankfurt; route updates; telemetry changes.
- Preset: click `NYC → SIN`; route updates; camera frames.
- Cable inspector: hover/click a known cable (use a test hook or data attribute); inspector appears; sever; reroute chip appears; repair; chip disappears.
- Scenario: open menu, apply Red Sea Cut; stats show negative deltas; menu shows active; restore all; stats return.
- No path: sever a critical cable or apply a scenario that isolates the route; `No viable path` appears; no crash.
- Mobile: 390×844; sheet collapsed/expanded; tabs switch; scenario list visible; no horizontal overflow.
- Keyboard: Tab to origin, Enter, ArrowDown, Enter; focus returns; Esc closes.
- Reduced motion: emulate `prefers-reduced-motion: reduce`; no pulse; route still visible.

### 14.3 Visual verification

- Screenshot at 1440×900 and 390×844; compare against `reference/desktop-default.png` and `reference/mobile-collapsed.png` for layout, spacing, color, and hierarchy.
- Verify:
  - Wordmark position/size.
  - Route pill position/size.
  - Telemetry hierarchy and number sizes.
  - Network dock alignment.
  - Globe crop/scale.
  - Cable density and glow.
  - Mobile sheet height/tabs.
- Do not pixel-copy the reference; match the feel and proportions.

### 14.4 Quality gates

- `npm run build` passes; no TypeScript errors.
- `npm run test` passes.
- No console errors/warnings on load or interaction.
- Lighthouse: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 95.
- No unhandled promise rejections.
- No dead buttons or links.
- No hardcoded telemetry numbers in JSX; all derive from the route.

---

## 15. Suggested file structure

```
/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  README.md
  public/
    data/
      hubs.json
      cables.json
      graph.json
      scenarios.json
    fonts/
      dm-sans-variable.woff2
  scripts/
    generate-data.ts
  src/
    main.tsx
    App.tsx
    styles/
      tokens.css
      global.css
      hud.css
      mobile.css
    scene/
      GlobeScene.ts
      globe/Globe.ts
      globe/Atmosphere.ts
      globe/Stars.ts
      globe/Land.ts
      cables/CableLayer.ts
      cables/CableRibbonMaterial.ts
      cables/RouteLayer.ts
      cables/PulseLayer.ts
      stations/StationLayer.ts
      picking/Picker.ts
      camera/CameraRig.ts
      shaders/
        cable.vert.glsl
        cable.frag.glsl
        pulse.vert.glsl
        pulse.frag.glsl
        atmosphere.vert.glsl
        atmosphere.frag.glsl
        stars.vert.glsl
        stars.frag.glsl
    components/
      Wordmark.tsx
      RouteSelector.tsx
      HubPicker.tsx
      DestinationCallout.tsx
      TelemetryPanel.tsx
      VelocitySpark.tsx
      Traceroute.tsx
      CableInspector.tsx
      NetworkDock.tsx
      ScenarioMenu.tsx
      CameraControls.tsx
      MobileSheet.tsx
      LoadingScreen.tsx
      ErrorBoundary.tsx
      ui/
        Button.tsx
        Badge.tsx
        Chip.tsx
        Surface.tsx
        Icon.tsx
        VisuallyHidden.tsx
    state/
      useAtlasStore.ts
      selectors.ts
    lib/
      geo.ts
      graph.ts
      routing.ts
      scenarios.ts
      format.ts
      animation.ts
      constants.ts
    types/
      atlas.ts
  tests/
    routing.test.ts
    geo.test.ts
    scenarios.test.ts
    e2e/
      atlas.spec.ts
```

Keep modules focused; split files over ~300 lines. The scene should be imperative and independent of React re-renders.

---

## 16. Build order

Work in this order; verify each phase before moving on.

1. **Scaffold + design tokens + static HUD.**
   - Vite + React + TS; tokens; wordmark, route pill, telemetry shell, dock shell, camera controls.
   - Verify layout at 1440×900 and 390×844 with placeholder data.
2. **Globe.**
   - Renderer, camera, controls, sphere, land, borders, graticule, atmosphere, stars.
   - Verify performance and visual match (dark, blue rim, crisp land).
3. **Data + cables + stations.**
   - Load/generate data; merged cable ribbons; stations; hubs; hover highlight.
   - Verify density and occlusion.
4. **Routing + telemetry.**
   - Graph, Dijkstra, route metrics, default LON→TYO, pulse, velocity spark, traceroute.
   - Verify numbers and animation.
5. **Pickers + camera framing.**
   - Hub picker, search, presets, endpoint selection, camera focus.
   - Verify keyboard and mobile sheet picker.
6. **Cable inspector + sever/repair.**
   - Hover/click, stats, histogram, action, reroute.
   - Verify route changes and fault visuals.
7. **Scenarios + stats deltas + restore.**
   - Seven scenarios, active states, multi-scenario, restore all.
   - Verify counts and no-path state.
8. **Mobile.**
   - Bottom sheet, tabs, drag, camera dolly, safe areas.
   - Verify 390×844 and 360×800.
9. **Accessibility + reduced motion.**
   - Focus, ARIA, live regions, keyboard, contrast.
10. **Performance + tests + polish.**
    - Budgets, memory, Lighthouse, unit/e2e, README, screenshots.

Do not skip phase 3 or 6. A beautiful globe without real routing is a fail; real routing without the visual layer is also a fail.

---

## 17. Acceptance checklist

A build is done only when all of these are true:

- [ ] `npm install` and `npm run dev` work; `npm run build` passes with zero TypeScript errors.
- [ ] Loading screen appears, then the globe with the default **LON → TYO** route.
- [ ] Default telemetry shows ~200–210ms RTT, ~19,000–20,000km, 4–6 hops, and a live pulse.
- [ ] The pulse travels outbound and back, with `Outbound` / `Return` switching and the live ms counting correctly.
- [ ] Origin/destination pills open pickers; search filters by city/country/code/IXP; presets work; `Esc` closes; keyboard works.
- [ ] Selecting a hub updates the route, camera, telemetry, and destination callout.
- [ ] Hovering a cable shows a pill; the inspector opens with name, status, kind, RFS, length, one-way, stations, and length distribution.
- [ ] `Sever Cable` turns the cable red, recomputes the route, shows a reroute chip and a fault row; `Repair Cable` restores it.
- [ ] Scissors on a traceroute hop severs that cable and updates the route.
- [ ] Applying `Red Sea Cut` severs all matching cables, updates stats with negative deltas, and shows an active scenario state.
- [ ] Multiple scenarios can be active; removing one does not repair cables still severed by another.
- [ ] `Restore all (N)` repairs everything and clears chips/scenario states.
- [ ] If no path exists, the UI shows `No viable path` with a clear reason and does not crash.
- [ ] Hovering a hub shows city/IXP/nets and latency/distance; isolated hubs show `Isolated` / `No viable path`.
- [ ] Stats hover highlights the layer; click pins the filter; `aria-pressed` updates.
- [ ] Mobile 390×844: top pill, globe, camera controls, bottom sheet; Route/Network tabs; expand/collapse; no overflow.
- [ ] Touch targets ≥44px; cable inspector opens on tap; no hover-only information.
- [ ] Keyboard: Tab order, Enter/Space, arrow keys in search, Esc closes, focus returns, focus ring visible.
- [ ] Screen reader announces route changes and outage updates; canvas has a label; buttons are labeled.
- [ ] `prefers-reduced-motion: reduce` disables intro/pulse/camera tween/rolling digits; the app remains functional.
- [ ] 60fps desktop, 30fps mobile; no console errors; no memory leaks after 5 minutes.
- [ ] Lighthouse Performance ≥85, Accessibility ≥95, Best Practices ≥95.
- [ ] No copied reference code/data/assets; branding is original or properly licensed.
- [ ] README documents run/build/data schema/regeneration/architecture/known limitations.
- [ ] Screenshots at 1440×900 and 390×844 are included in the repo.

---

## 18. Deliverables

Provide:

1. Complete source code in the working directory.
2. `README.md` with:
   - What it is.
   - Screenshot(s).
   - `npm install`, `npm run dev`, `npm run build`, `npm run test`.
   - Data schema and how to regenerate/replace data.
   - Architecture overview (scene, state, routing).
   - Performance notes and browser support.
   - Known limitations.
3. A deployed URL if the environment supports it (otherwise a local build screenshot).
4. A short final response summarizing:
   - What was built.
   - How to run it.
   - What is implemented vs. any gaps.
   - The default route numbers and a note that they derive from the data.

Do not claim a feature works if it does not. Do not hide missing pieces. If something is incomplete, say so plainly and explain the closest working alternative.

---

## Appendix A — Reference capture notes

Use these captures to calibrate proportions and hierarchy, not to copy pixels.

- **`desktop-default.png`**: Globe fills the frame and is slightly cropped. Wordmark top-left in three tight lines. Route pill top-right. Destination card floats near Tokyo. Big `62.6 ms` bottom-left, meta line, `Velocity` sparkline, traceroute list. Stats 2×2 bottom-right. Camera capsule bottom-center. Cables are dense, bright blue, with a white pulse on the route.
- **`desktop-origin-picker.png`**: Picker is a 400px glass card anchored under the route pill. Search row with magnifier and `Esc` hint. Preset chips. Hub rows with blue code chip, city, IXP right-aligned, check for selected. Telemetry updates to `105.1 ms`, `206.6 ms RTT`, `19,893 km`, `Return`.
- **`desktop-outage-menu.png`**: Scenario menu is anchored above the stats, 300px wide, with a `7` badge. Rows show lightning icon, label, and `31 cables` right-aligned. The globe is unchanged until a row is clicked.
- **`desktop-red-sea-active.png`**: Active scenario: red left border, `31 cut`, `1 active` badge. Stats show `-51`, `-30`, `-1`, `-1` in red. Telemetry shows `85.7 ms`, `232.1 ms RTT`, `19,445 km`, `Outbound`, `+25.5 ms Rerouted`, `Restore all (31)`. Traceroute has a red `SeaMeWe-5 +30` fault row. The route is visibly rerouted; severed cables are red.
- **`mobile-collapsed.png`**: Top route pill full-width. Globe centered, fully visible. Camera capsule above the sheet. Bottom sheet collapsed with big `76.3 ms`, meta, and reroute/restore chips. Wordmark hidden.
- **`mobile-route-expanded.png`**: Sheet expanded to ~62vh. Header, chips, Route/Network tabs, velocity spark, traceroute with fault row. Globe shifted up but still visible.
- **`mobile-network.png`**: Network tab: 2×2 stats with red deltas, `Outage scenarios` header with `1 active` badge, scenario rows with `31 cut` / `29 cables`.

Match the *density* and *hierarchy*, not the exact pixel values. The reference is a dark instrument panel with a living globe; keep it quiet, precise, and blue.

---

## Appendix B — Definition of "done"

A reviewer should be able to open the app and, within 30 seconds, do all of the following without instructions:

1. Understand that it is a global fiber map.
2. Drag and zoom the globe.
3. Change the route.
4. See latency, distance, and hops.
5. Inspect a cable.
6. Cut a cable and watch the route change.
7. Apply an outage scenario.
8. Restore the network.
9. Do it again on a phone.

If any of those steps is confusing, broken, or visually noisy, the build is not done.
