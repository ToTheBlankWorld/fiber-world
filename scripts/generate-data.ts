import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Cable, CableKind, Graph, GraphEdge, GraphNode, Hub, Scenario } from '../src/types/atlas';
import { RoutingEngine } from '../src/lib/routing';
import { computeScenarioCableMap } from '../src/lib/scenarios';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data');
const TG_DIR = path.join(ROOT, 'scripts', 'cache', 'telegeography');

const DEG2RAD = Math.PI / 180;
function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const p1 = lat1 * DEG2RAD;
  const p2 = lat2 * DEG2RAD;
  const dp = (lat2 - lat1) * DEG2RAD;
  const dl = (lon2 - lon1) * DEG2RAD;
  const a = Math.sin(dp * 0.5) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl * 0.5) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function normalizeLon(lon: number): number {
  let l = lon;
  while (l > 180) l -= 360;
  while (l < -180) l += 360;
  return round3(l);
}

// ---------------------------------------------------------------------------
// 1. Seed 40 IXP Hubs
// ---------------------------------------------------------------------------
const HUBS: Hub[] = [
  { id: 'lon', code: 'LON', name: 'London', country: 'United Kingdom', ixp: 'LINX LON1', ixpNets: 837, lat: 51.507, lon: -0.128 },
  { id: 'fra', code: 'FRA', name: 'Frankfurt', country: 'Germany', ixp: 'DE-CIX Frankfurt', ixpNets: 1022, lat: 50.11, lon: 8.682 },
  { id: 'ams', code: 'AMS', name: 'Amsterdam', country: 'Netherlands', ixp: 'AMS-IX', ixpNets: 900, lat: 52.367, lon: 4.904 },
  { id: 'par', code: 'PAR', name: 'Paris', country: 'France', ixp: 'France-IX Paris', ixpNets: 450, lat: 48.856, lon: 2.352 },
  { id: 'mrs', code: 'MRS', name: 'Marseille', country: 'France', ixp: 'France-IX Marseille', ixpNets: 220, lat: 43.296, lon: 5.369 },
  { id: 'lis', code: 'LIS', name: 'Lisbon', country: 'Portugal', ixp: 'GigaPIX Lisbon', ixpNets: 150, lat: 38.722, lon: -9.139 },
  { id: 'mad', code: 'MAD', name: 'Madrid', country: 'Spain', ixp: 'ESpanix', ixpNets: 180, lat: 40.416, lon: -3.703 },
  { id: 'mil', code: 'MIL', name: 'Milan', country: 'Italy', ixp: 'MIX Milan', ixpNets: 250, lat: 45.464, lon: 9.19 },
  { id: 'sto', code: 'STO', name: 'Stockholm', country: 'Sweden', ixp: 'STHIX', ixpNets: 300, lat: 59.329, lon: 18.068 },
  { id: 'hel', code: 'HEL', name: 'Helsinki', country: 'Finland', ixp: 'FICIX', ixpNets: 200, lat: 60.169, lon: 24.938 },
  { id: 'waw', code: 'WAW', name: 'Warsaw', country: 'Poland', ixp: 'PLIX', ixpNets: 250, lat: 52.229, lon: 21.011 },
  { id: 'ist', code: 'IST', name: 'Istanbul', country: 'Türkiye', ixp: 'IST-IX', ixpNets: 200, lat: 41.008, lon: 28.978 },
  { id: 'dxb', code: 'DXB', name: 'Dubai', country: 'United Arab Emirates', ixp: 'UAE-IX', ixpNets: 200, lat: 25.204, lon: 55.27 },
  { id: 'bom', code: 'BOM', name: 'Mumbai', country: 'India', ixp: 'Mumbai IX', ixpNets: 300, lat: 19.076, lon: 72.877 },
  { id: 'maa', code: 'MAA', name: 'Chennai', country: 'India', ixp: 'Chennai IX', ixpNets: 150, lat: 13.083, lon: 80.27 },
  { id: 'sin', code: 'SIN', name: 'Singapore', country: 'Singapore', ixp: 'SGIX', ixpNets: 500, lat: 1.352, lon: 103.82 },
  { id: 'hkg', code: 'HKG', name: 'Hong Kong', country: 'Hong Kong', ixp: 'HKIX', ixpNets: 400, lat: 22.319, lon: 114.169 },
  { id: 'tyo', code: 'TYO', name: 'Tokyo', country: 'Japan', ixp: 'BBIX Tokyo', ixpNets: 355, lat: 35.676, lon: 139.65 },
  { id: 'osa', code: 'OSA', name: 'Osaka', country: 'Japan', ixp: 'JPIX Osaka', ixpNets: 200, lat: 34.694, lon: 135.502 },
  { id: 'sel', code: 'SEL', name: 'Seoul', country: 'South Korea', ixp: 'KINX', ixpNets: 250, lat: 37.567, lon: 126.978 },
  { id: 'tpe', code: 'TPE', name: 'Taipei', country: 'Taiwan', ixp: 'TWIX', ixpNets: 150, lat: 25.033, lon: 121.565 },
  { id: 'syd', code: 'SYD', name: 'Sydney', country: 'Australia', ixp: 'IX Australia', ixpNets: 300, lat: -33.869, lon: 151.209 },
  { id: 'mel', code: 'MEL', name: 'Melbourne', country: 'Australia', ixp: 'VICIX', ixpNets: 150, lat: -37.814, lon: 144.963 },
  { id: 'per', code: 'PER', name: 'Perth', country: 'Australia', ixp: 'IX Australia Perth', ixpNets: 80, lat: -31.953, lon: 115.857 },
  { id: 'akl', code: 'AKL', name: 'Auckland', country: 'New Zealand', ixp: 'APE', ixpNets: 80, lat: -36.848, lon: 174.763 },
  { id: 'jnb', code: 'JNB', name: 'Johannesburg', country: 'South Africa', ixp: 'NAP Africa', ixpNets: 150, lat: -26.204, lon: 28.047 },
  { id: 'cpt', code: 'CPT', name: 'Cape Town', country: 'South Africa', ixp: 'CINX', ixpNets: 100, lat: -33.925, lon: 18.424 },
  { id: 'nbo', code: 'NBO', name: 'Nairobi', country: 'Kenya', ixp: 'KIXP', ixpNets: 80, lat: -1.292, lon: 36.822 },
  { id: 'los', code: 'LOS', name: 'Lagos', country: 'Nigeria', ixp: 'IXPN', ixpNets: 80, lat: 6.524, lon: 3.379 },
  { id: 'cai', code: 'CAI', name: 'Cairo', country: 'Egypt', ixp: 'Cairo IX', ixpNets: 100, lat: 30.044, lon: 31.235 },
  { id: 'nyc', code: 'NYC', name: 'New York', country: 'United States', ixp: 'DE-CIX NY', ixpNets: 500, lat: 40.713, lon: -74.006 },
  { id: 'ash', code: 'ASH', name: 'Ashburn', country: 'United States', ixp: 'Equinix Ashburn', ixpNets: 600, lat: 39.043, lon: -77.487 },
  { id: 'chi', code: 'CHI', name: 'Chicago', country: 'United States', ixp: 'Equinix Chicago', ixpNets: 300, lat: 41.878, lon: -87.63 },
  { id: 'dfw', code: 'DFW', name: 'Dallas', country: 'United States', ixp: 'DE-CIX Dallas', ixpNets: 200, lat: 32.777, lon: -96.797 },
  { id: 'lax', code: 'LAX', name: 'Los Angeles', country: 'United States', ixp: 'Any2LA', ixpNets: 400, lat: 34.052, lon: -118.244 },
  { id: 'sea', code: 'SEA', name: 'Seattle', country: 'United States', ixp: 'SIX', ixpNets: 250, lat: 47.606, lon: -122.332 },
  { id: 'mia', code: 'MIA', name: 'Miami', country: 'United States', ixp: 'NOTA', ixpNets: 200, lat: 25.762, lon: -80.192 },
  { id: 'sao', code: 'SAO', name: 'São Paulo', country: 'Brazil', ixp: 'IX.br São Paulo', ixpNets: 700, lat: -23.551, lon: -46.633 },
  { id: 'bog', code: 'BOG', name: 'Bogotá', country: 'Colombia', ixp: 'IXP Colombia', ixpNets: 100, lat: 4.711, lon: -74.072 },
  { id: 'mex', code: 'MEX', name: 'Mexico City', country: 'Mexico', ixp: 'Mexico IX', ixpNets: 150, lat: 19.433, lon: -99.133 },
];

const HUB_MAP = new Map(HUBS.map((h) => [h.id, h]));

// ---------------------------------------------------------------------------
// 2. Country Name -> ISO-2 Region Code Mapper
// ---------------------------------------------------------------------------
const COUNTRY_ISO_OVERRIDES: Record<string, string> = {
  'congo, dem. rep.': 'CD',
  'congo, rep.': 'CG',
  "côte d'ivoire": 'CI',
  'sao tome and principe': 'ST',
  'virgin islands (u.s.)': 'VI',
  'antigua and barbuda': 'AG',
  'saint kitts and nevis': 'KN',
  'turks and caicos islands': 'TC',
  myanmar: 'MM',
  'virgin islands (u.k.)': 'VG',
  'saint vincent and the grenadines': 'VC',
  'bonaire, sint eustatius and saba': 'BQ',
  'saint barthélemy': 'BL',
  'trinidad and tobago': 'TT',
  'saint lucia': 'LC',
  'saint helena, ascension and tristan da cunha': 'SH',
  'saint martin': 'MF',
  turkey: 'TR',
  'saint pierre and miquelon': 'PM',
  'wallis and futuna': 'WF',
};

function buildCountryToIsoMap(): Map<string, string> {
  const dn = new Intl.DisplayNames(['en'], { type: 'region' });
  const map = new Map<string, string>(Object.entries(COUNTRY_ISO_OVERRIDES));
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const label = dn.of(code);
      if (label && label !== code && !map.has(label.toLowerCase())) {
        map.set(label.toLowerCase(), code);
      }
    }
  }
  return map;
}

const COUNTRY_TO_ISO = buildCountryToIsoMap();

function toIso2(country: string | undefined): string {
  if (!country) return 'XX';
  const found = COUNTRY_TO_ISO.get(country.trim().toLowerCase());
  if (found) return found;
  return country.trim().slice(0, 2).toUpperCase();
}

// ---------------------------------------------------------------------------
// 3. Bake 4096x2048 Earth Texture + Borders JSON from world-atlas & Natural Earth
// ---------------------------------------------------------------------------
type Pt = [number, number];

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePngRGBA(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const srcStart = y * width * 4;
    raw.set(rgba.subarray(srcStart, srcStart + width * 4), rowStart + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function valueNoise2D(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const hash = (ix: number, iy: number) => {
    const h = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return h - Math.floor(h);
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return (
    hash(xi, yi) +
    (hash(xi + 1, yi) - hash(xi, yi)) * u +
    (hash(xi, yi + 1) - hash(xi, yi)) * v +
    (hash(xi, yi) - hash(xi + 1, yi) - hash(xi, yi + 1) + hash(xi + 1, yi + 1)) * u * v
  );
}

function fbm(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

function rasterizeRingScanline(
  rings: number[][][],
  width: number,
  height: number,
  mask: Uint8Array,
  value: number,
): void {
  // Unwrap each ring continuously across +-180 deg so antimeridian-crossing landmasses
  // (e.g. Chukotka, Wrangel Island, Fiji) stay closed and never invert parity.
  const unwrappedRings: [number, number][][] = [];
  for (const ring of rings) {
    if (ring.length < 3) continue;
    const pts: [number, number][] = [];
    let prevLon = ring[0][0];
    pts.push([prevLon, ring[0][1]]);
    for (let i = 1; i < ring.length; i++) {
      let lon = ring[i][0];
      while (lon - prevLon > 180) lon -= 360;
      while (lon - prevLon < -180) lon += 360;
      pts.push([lon, ring[i][1]]);
      prevLon = lon;
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    // Antarctica spans 360 deg around the South Pole: close cleanly down at lat -90
    if (Math.abs(last[0] - first[0]) > 180) {
      pts.push([last[0], -90], [first[0], -90]);
    }
    unwrappedRings.push(pts);
  }

  const nodes: number[] = [];
  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) / height) * 180;
    nodes.length = 0;
    for (const ring of unwrappedRings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const x1 = ring[i][0];
        const y1 = ring[i][1];
        const x2 = ring[j][0];
        const y2 = ring[j][1];
        if ((y1 < lat && y2 >= lat) || (y2 < lat && y1 >= lat)) {
          nodes.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
    }
    if (nodes.length < 2) continue;
    nodes.sort((a, b) => a - b);
    const rowOffset = y * width;
    for (let i = 0; i < nodes.length - 1; i += 2) {
      const xStart = Math.floor(((nodes[i] + 180) / 360) * width);
      const xEnd = Math.ceil(((nodes[i + 1] + 180) / 360) * width);
      for (let x = xStart; x <= xEnd; x++) {
        const wx = ((x % width) + width) % width;
        mask[rowOffset + wx] = value;
      }
    }
  }
}

function simplifyDouglasPeucker(pts: Pt[], tolSq: number): Pt[] {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];

  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end - start <= 1) continue;
    const [ax, ay] = pts[start];
    const [bx, by] = pts[end];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let maxDistSq = -1;
    let maxIdx = -1;
    for (let i = start + 1; i < end; i++) {
      const [px, py] = pts[i];
      let dSq: number;
      if (lenSq < 1e-12) {
        dSq = (px - ax) ** 2 + (py - ay) ** 2;
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
        const projX = ax + t * dx;
        const projY = ay + t * dy;
        dSq = (px - projX) ** 2 + (py - projY) ** 2;
      }
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }
    if (maxDistSq > tolSq && maxIdx > start && maxIdx < end) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

function buildEarthAssets(forceTexture: boolean): void {
  const texPath = path.join(OUT_DIR, 'earth-surface.png');
  const bordersPath = path.join(OUT_DIR, 'borders.json');
  if (!forceTexture && fs.existsSync(texPath) && fs.existsSync(bordersPath)) {
    return;
  }

  const land10mPath = path.join(ROOT, 'node_modules', 'world-atlas', 'land-10m.json');
  const land50mPath = path.join(ROOT, 'node_modules', 'world-atlas', 'land-50m.json');
  const countries50mPath = path.join(ROOT, 'node_modules', 'world-atlas', 'countries-50m.json');
  const admin1CachePath = path.join(ROOT, 'scripts', 'cache', 'ne_10m_admin_1.geojson');
  const lakesCachePath = path.join(ROOT, 'scripts', 'cache', 'ne_50m_lakes.geojson');

  const landTopoPath = fs.existsSync(land10mPath) ? land10mPath : land50mPath;
  const landTopo = JSON.parse(fs.readFileSync(landTopoPath, 'utf8')) as Topology<{
    land: GeometryCollection;
  }>;
  const countriesTopo = JSON.parse(fs.readFileSync(countries50mPath, 'utf8')) as Topology<{
    countries: GeometryCollection;
  }>;

  if (forceTexture || !fs.existsSync(texPath)) {
    const landGeo = feature(landTopo, landTopo.objects.land);
    const W = 4096;
    const H = 2048;
    const landMask = new Uint8Array(W * H);

    const collectPolygons = (geom: any): number[][][][] => {
      if (!geom) return [];
      if (geom.type === 'FeatureCollection') return geom.features.flatMap((f: any) => collectPolygons(f));
      if (geom.type === 'Feature') return collectPolygons(geom.geometry);
      if (geom.type === 'Polygon') return [geom.coordinates];
      if (geom.type === 'MultiPolygon') return geom.coordinates;
      return [];
    };

    for (const poly of collectPolygons(landGeo)) {
      if (poly.length > 0) {
        rasterizeRingScanline([poly[0]], W, H, landMask, 1);
        for (let h = 1; h < poly.length; h++) {
          rasterizeRingScanline([poly[h]], W, H, landMask, 0);
        }
      }
    }

    if (fs.existsSync(lakesCachePath)) {
      const lakesGeo = JSON.parse(fs.readFileSync(lakesCachePath, 'utf8'));
      for (const poly of collectPolygons(lakesGeo)) {
        if (poly.length > 0) {
          rasterizeRingScanline([poly[0]], W, H, landMask, 0);
        }
      }
    }

    const rgba = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      const ny = (y / H) * 36;
      const latFactor = Math.sin((y / H) * Math.PI);
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const xm = x > 0 ? x - 1 : W - 1;
        const xp = x < W - 1 ? x + 1 : 0;
        const ym = y > 0 ? y - 1 : 0;
        const yp = y < H - 1 ? y + 1 : H - 1;
        const coverage =
          (landMask[idx] * 4 +
            landMask[y * W + xm] +
            landMask[y * W + xp] +
            landMask[ym * W + x] +
            landMask[yp * W + x]) /
          8;

        const n = fbm((x / W) * 72, ny);
        const oceanVar = (n - 0.5) * 2.4;
        const oR = 14 + oceanVar;
        const oG = 16 + oceanVar;
        const oB = 22 + oceanVar * 1.1;

        const relief = (n - 0.48) * 6.5 * latFactor;
        const lR = 37 + relief;
        const lG = 40 + relief;
        const lB = 49 + relief * 1.08;

        const outIdx = idx * 4;
        rgba[outIdx] = Math.max(0, Math.min(255, Math.round(oR + (lR - oR) * coverage)));
        rgba[outIdx + 1] = Math.max(0, Math.min(255, Math.round(oG + (lG - oG) * coverage)));
        rgba[outIdx + 2] = Math.max(0, Math.min(255, Math.round(oB + (lB - oB) * coverage)));
        rgba[outIdx + 3] = 255;
      }
    }
    const pngBuf = encodePngRGBA(W, H, rgba);
    fs.writeFileSync(texPath, pngBuf);
    console.log(`Generated earth-surface.png (${(pngBuf.length / 1024).toFixed(1)} KB)`);
  }

  if (forceTexture || !fs.existsSync(bordersPath)) {
    const coastMesh = mesh(countriesTopo, countriesTopo.objects.countries, (a, b) => a === b);
    const borderMesh = mesh(countriesTopo, countriesTopo.objects.countries, (a, b) => a !== b);

    const simplifyLines = (lines: number[][][], tolDeg: number): number[][] => {
      const tolSq = tolDeg * tolDeg;
      const out: number[][] = [];
      for (const raw of lines) {
        if (raw.length < 2) continue;
        const pts: Pt[] = raw.map(([lon, lat]) => [lon, lat]);
        const simp = simplifyDouglasPeucker(pts, tolSq);
        if (simp.length >= 2) {
          out.push(simp.flatMap(([lon, lat]) => [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100]));
        }
      }
      return out;
    };

    let stateLines: number[][] = [];
    if (fs.existsSync(admin1CachePath)) {
      const admin1Geo = JSON.parse(fs.readFileSync(admin1CachePath, 'utf8'));
      const rawStates: number[][][] = [];
      for (const feat of admin1Geo.features ?? []) {
        const g = feat.geometry;
        if (!g) continue;
        if (g.type === 'LineString') rawStates.push(g.coordinates);
        else if (g.type === 'MultiLineString') {
          for (const l of g.coordinates) rawStates.push(l);
        }
      }
      stateLines = simplifyLines(rawStates, 0.045);
    }

    const land50mTopo = JSON.parse(fs.readFileSync(land50mPath, 'utf8')) as Topology<{
      land: GeometryCollection;
    }>;
    const land50mGeo = feature(land50mTopo, land50mTopo.objects.land);
    const landRawRings: number[][][] = [];
    const collectOuterRings = (geom: any): void => {
      if (!geom) return;
      if (geom.type === 'FeatureCollection') geom.features.forEach((f: any) => collectOuterRings(f.geometry));
      else if (geom.type === 'Feature') collectOuterRings(geom.geometry);
      else if (geom.type === 'Polygon' && geom.coordinates[0]) landRawRings.push(geom.coordinates[0]);
      else if (geom.type === 'MultiPolygon') geom.coordinates.forEach((p: any) => p[0] && landRawRings.push(p[0]));
    };
    collectOuterRings(land50mGeo);
    const landPolys = simplifyLines(landRawRings, 0.16).filter((arr) => arr.length >= 8);

    const bordersStr = JSON.stringify({
      coastlines: simplifyLines(coastMesh.coordinates, 0.03),
      borders: simplifyLines(borderMesh.coordinates, 0.03),
      states: stateLines,
      landPolys,
    });
    fs.writeFileSync(bordersPath, bordersStr);
    console.log(`Generated borders.json (${(Buffer.byteLength(bordersStr) / 1024).toFixed(1)} KB)`);
  }
}

// ---------------------------------------------------------------------------
// 4. 18 Terrestrial Optical Backbone Corridors
// ---------------------------------------------------------------------------
interface TerrestrialSpec {
  id: string;
  name: string;
  from: string;
  to: string;
  waypoints: Pt[];
  owners: string;
  rfs: string;
  countries: string[];
}

const TERRESTRIAL_TRUNKS: TerrestrialSpec[] = [
  { id: 't-pan-eu', name: 'Pan-European Core Ring', from: 'lon', to: 'mrs', waypoints: [[-0.13, 51.51], [1.3, 50.5], [2.35, 48.86], [4.1, 46.2], [4.9, 44.4], [5.37, 43.3]], owners: 'EU Fiber Consortium', rfs: '2016', countries: ['GB', 'FR'] },
  { id: 't-euroroute', name: 'EuroRoute West', from: 'lon', to: 'par', waypoints: [[-0.13, 51.51], [1.2, 50.8], [2.1, 49.7], [2.35, 48.86]], owners: 'EuroTransit', rfs: '2018', countries: ['GB', 'FR'] },
  { id: 't-lon-ams', name: 'North Sea Terrestrial Corridor', from: 'lon', to: 'ams', waypoints: [[-0.13, 51.51], [1.4, 51.8], [3.2, 52.1], [4.9, 52.37]], owners: 'Reliance / Colt', rfs: '2017', countries: ['GB', 'NL'] },
  { id: 't-rhine', name: 'Rhine-North Core', from: 'fra', to: 'ams', waypoints: [[8.68, 50.11], [7.1, 51.1], [5.9, 51.9], [4.9, 52.37]], owners: 'DE-CIX / EU Networks', rfs: '2015', countries: ['DE', 'NL'] },
  { id: 't-ce-direct', name: 'Central Europe Direct', from: 'fra', to: 'par', waypoints: [[8.68, 50.11], [6.8, 49.5], [4.4, 49.1], [2.35, 48.86]], owners: 'Orange / DT', rfs: '2019', countries: ['DE', 'FR'] },
  { id: 't-alpine', name: 'Alpine Optical Trunk', from: 'fra', to: 'mil', waypoints: [[8.68, 50.11], [8.5, 48.2], [8.8, 46.6], [9.19, 45.46]], owners: 'Sparkle / Retelit', rfs: '2020', countries: ['DE', 'CH', 'IT'] },
  { id: 't-gotthard', name: 'Gotthard Backbone', from: 'fra', to: 'mil', waypoints: [[8.68, 50.11], [7.8, 47.6], [8.6, 46.5], [9.19, 45.46]], owners: 'Swisscom Carrier', rfs: '2021', countries: ['DE', 'CH', 'IT'] },
  { id: 't-ce-east', name: 'Central-East Backbone', from: 'fra', to: 'waw', waypoints: [[8.68, 50.11], [11.8, 51.1], [16.5, 51.7], [21.01, 52.23]], owners: 'Exatel / Telekom', rfs: '2018', countries: ['DE', 'PL'] },
  { id: 't-benelux', name: 'Benelux Fiber Ring', from: 'par', to: 'ams', waypoints: [[2.35, 48.86], [3.1, 50.3], [4.2, 51.4], [4.9, 52.37]], owners: 'Eurofiber', rfs: '2019', countries: ['FR', 'BE', 'NL'] },
  { id: 't-ligurian', name: 'Ligurian Terrestrial Link', from: 'mrs', to: 'mil', waypoints: [[5.37, 43.3], [7.1, 43.9], [8.3, 44.6], [9.19, 45.46]], owners: 'Sparkle / Zayo', rfs: '2020', countries: ['FR', 'IT'] },
  { id: 't-iberian', name: 'Iberian Core Mesh', from: 'lis', to: 'mad', waypoints: [[-9.14, 38.72], [-7.2, 39.3], [-5.2, 39.9], [-3.7, 40.42]], owners: 'Telxius / EllaLink Terrestrial', rfs: '2021', countries: ['PT', 'ES'] },
  { id: 't-balkan', name: 'Balkan-Carpathian Spine', from: 'ist', to: 'waw', waypoints: [[28.98, 41.01], [27.2, 43.8], [24.8, 47.0], [22.8, 49.8], [21.01, 52.23]], owners: 'Turkcell / GTS', rfs: '2019', countries: ['TR', 'BG', 'RO', 'PL'] },
  { id: 't-nordic', name: 'Scandinavian Mesh', from: 'sto', to: 'hel', waypoints: [[18.07, 59.33], [21.5, 60.5], [24.94, 60.17]], owners: 'Telia / GlobalConnect', rfs: '2018', countries: ['SE', 'FI'] },
  { id: 't-safrica', name: 'South African Core', from: 'jnb', to: 'cpt', waypoints: [[28.05, -26.2], [25.2, -29.0], [21.8, -32.0], [18.42, -33.93]], owners: 'Liquid / Openserve', rfs: '2017', countries: ['ZA'] },
  { id: 't-ne-corridor', name: 'Northeast Corridor Fiber', from: 'ash', to: 'nyc', waypoints: [[-77.49, 39.04], [-76.2, 39.6], [-74.9, 40.2], [-74.01, 40.71]], owners: 'Zayo / Crown Castle', rfs: '2016', countries: ['US'] },
  { id: 't-us-north', name: 'US Northern Transcontinental', from: 'nyc', to: 'chi', waypoints: [[-74.01, 40.71], [-77.5, 41.0], [-81.8, 41.5], [-85.2, 41.7], [-87.63, 41.88]], owners: 'Lumen / Zayo', rfs: '2015', countries: ['US'] },
  { id: 't-midwest-south', name: 'Midwest-South Trunk', from: 'chi', to: 'dfw', waypoints: [[-87.63, 41.88], [-90.2, 38.6], [-93.5, 35.8], [-96.8, 32.78]], owners: 'AT&T / Lumen', rfs: '2017', countries: ['US'] },
  { id: 't-us-south', name: 'US Southern Transcontinental', from: 'dfw', to: 'lax', waypoints: [[-96.8, 32.78], [-102.5, 32.4], [-109.5, 32.6], [-114.8, 33.4], [-118.24, 34.05]], owners: 'Lumen / Verizon', rfs: '2018', countries: ['US'] },
];

// Additional US NW + Europe/Med metro interconnectivity is woven via coastal & hub metro links
const SCENARIOS: Scenario[] = [
  {
    id: 'red-sea',
    label: 'Red Sea Cut',
    description: 'Severs Suez, Red Sea, and Gulf of Aden corridors',
    corridor: [[32, 30], [44, 30], [44, 12], [32, 12]],
  },
  {
    id: 'transatlantic',
    label: 'Transatlantic Blackout',
    description: 'Severs Europe ↔ North America subsea links',
    corridor: [[-75, 60], [-10, 60], [-10, 35], [-75, 35]],
  },
  {
    id: 'malacca-luzon',
    label: 'Luzon & Malacca Cut',
    description: 'Severs Malacca and Luzon Strait cables',
    corridor: [[95, 25], [125, 25], [125, -5], [95, -5]],
  },
  {
    id: 'transpacific',
    label: 'Transpacific Cut',
    description: 'Severs Americas ↔ East Asia crossings',
    corridor: [[140, 55], [180, 55], [180, 20], [140, 20]],
    corridors: [
      [[140, 55], [180, 55], [180, 20], [140, 20]],
      [[-180, 55], [-130, 55], [-130, 20], [-180, 20]],
    ],
  },
  {
    id: 'panama-caribbean',
    label: 'Panama & Caribbean',
    description: 'Severs North ↔ South America crossings',
    corridor: [[-90, 25], [-60, 25], [-60, 5], [-90, 5]],
  },
  {
    id: 'english-channel',
    label: 'English Channel Cut',
    description: 'Severs UK ↔ Europe and Channel approaches',
    corridor: [[-6, 52], [3, 52], [3, 48], [-6, 48]],
  },
  {
    id: 'cape-hope',
    label: 'Cape of Good Hope',
    description: 'Severs Europe ↔ Asia via the Cape',
    corridor: [[10, -40], [30, -40], [30, -20], [10, -20]],
  },
];

interface TgAllItem {
  id: string;
  name: string;
}

interface TgLandingPointRef {
  id: string;
  name: string;
  country: string;
  is_tbd: boolean | null;
}

interface TgCableMeta {
  id: string;
  name: string;
  length?: string | null;
  landing_points?: TgLandingPointRef[];
  owners?: string | null;
  suppliers?: string | null;
  rfs?: string | null;
  rfs_year?: number | null;
  is_planned?: boolean;
  url?: string | null;
  notes?: string | null;
}

interface TgGeoFeature {
  properties: { id: string; name: string };
  geometry: { type: string; coordinates: any };
}

interface TgLpFeature {
  properties: { id: string; name: string; is_tbd?: boolean };
  geometry: { type: string; coordinates: [number, number] };
}

function parseCableLengthKm(lengthStr: string | null | undefined, polylines: Pt[][]): number {
  if (lengthStr && lengthStr !== 'n.a.') {
    const num = Number(lengthStr.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  let total = 0;
  for (const poly of polylines) {
    for (let i = 1; i < poly.length; i++) {
      total += haversineKm(poly[i - 1][0], poly[i - 1][1], poly[i][0], poly[i][1]);
    }
  }
  return Math.max(1, Math.round(total));
}

function parseCityName(rawName: string, country?: string): string {
  if (!rawName) return 'Landing Station';
  if (country && rawName.endsWith(`, ${country}`)) {
    return rawName.slice(0, rawName.length - country.length - 2).trim();
  }
  const idx = rawName.lastIndexOf(',');
  return idx > 0 ? rawName.slice(0, idx).trim() : rawName.trim();
}

function addUndirectedEdge(
  edges: GraphEdge[],
  u: number,
  v: number,
  cableId: string,
  polyIndex: number,
  distKm: number,
  latencyMs: number,
  kind: CableKind | 'metro',
): void {
  if (u === v) return;
  const dKm = Math.max(0.5, Math.round(distKm * 10) / 10);
  const lat = round3(Math.max(0.02, latencyMs));
  edges.push({ u, v, cableId, polyIndex, distKm: dKm, latencyMs: lat, kind });
  edges.push({ u: v, v: u, cableId, polyIndex, distKm: dKm, latencyMs: lat, kind });
}

function generateAll(): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const forceTexture = process.argv.includes('--force-tex');
  buildEarthAssets(forceTexture);

  const allCablesList = JSON.parse(fs.readFileSync(path.join(TG_DIR, 'all.json'), 'utf8')) as TgAllItem[];
  const cableGeo = JSON.parse(fs.readFileSync(path.join(TG_DIR, 'cable-geo.json'), 'utf8')) as {
    features: TgGeoFeature[];
  };
  const lpGeo = JSON.parse(fs.readFileSync(path.join(TG_DIR, 'landing-point-geo.json'), 'utf8')) as {
    features: TgLpFeature[];
  };

  const lpFeatureById = new Map<string, TgLpFeature>();
  for (const f of lpGeo.features) {
    lpFeatureById.set(f.properties.id, f);
  }

  const linesByCableId = new Map<string, Pt[][]>();
  for (const f of cableGeo.features) {
    const id = f.properties.id;
    let bucket = linesByCableId.get(id);
    if (!bucket) {
      bucket = [];
      linesByCableId.set(id, bucket);
    }
    const rawCoords = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const line of rawCoords as Pt[]) {
      if (!Array.isArray(line) || line.length < 2) continue;
      bucket.push(line.map(([lon, lat]) => [normalizeLon(lon), round3(lat)] as Pt));
    }
  }

  const cables: Cable[] = [];
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  // 1. Add 40 IXP Hub nodes
  const hubNodeMap = new Map<string, number>();
  for (const hub of HUBS) {
    const id = nodes.length;
    nodes.push({
      id,
      lat: hub.lat,
      lon: hub.lon,
      kind: 'hub',
      label: hub.name,
      cityId: hub.id,
      country: hub.country,
      countryCode: toIso2(hub.country),
    });
    hubNodeMap.set(hub.id, id);
  }

  // 2. Add canonical Station nodes from real TeleGeography landing points
  const stationNodeByTgId = new Map<string, number>();
  for (const f of lpGeo.features) {
    const tgId = f.properties.id;
    const [rawLon, rawLat] = f.geometry.coordinates;
    const rawName = f.properties.name;
    const lastComma = rawName.lastIndexOf(',');
    const countryGuess = lastComma > 0 ? rawName.slice(lastComma + 1).trim() : '';
    const nodeId = nodes.length;
    nodes.push({
      id: nodeId,
      lat: round3(rawLat),
      lon: normalizeLon(rawLon),
      kind: 'station',
      label: parseCityName(rawName, countryGuess),
      stationId: `st:${tgId}`,
      country: countryGuess,
      countryCode: toIso2(countryGuess),
    });
    stationNodeByTgId.set(tgId, nodeId);
  }

  // Enrich station country/label cleanly from cable metadata landing_points when exact
  for (const item of allCablesList) {
    const meta = JSON.parse(
      fs.readFileSync(path.join(TG_DIR, 'cables', `${item.id}.json`), 'utf8'),
    ) as TgCableMeta;
    for (const lp of meta.landing_points ?? []) {
      const nId = stationNodeByTgId.get(lp.id);
      if (nId !== undefined) {
        const node = nodes[nId];
        node.country = lp.country;
        node.countryCode = toIso2(lp.country);
        node.label = parseCityName(lp.name, lp.country);
      }
    }
  }

  // 3. Add all 714 real TeleGeography subsea cables & build stitched per-cable graph
  for (const item of allCablesList) {
    const meta = JSON.parse(
      fs.readFileSync(path.join(TG_DIR, 'cables', `${item.id}.json`), 'utf8'),
    ) as TgCableMeta;
    const polylines = linesByCableId.get(item.id) ?? [];
    if (polylines.length === 0) continue;

    const countrySet = new Set<string>();
    for (const lp of meta.landing_points ?? []) {
      if (lp.country) countrySet.add(toIso2(lp.country));
    }

    const lengthKm = parseCableLengthKm(meta.length, polylines);
    const rfs =
      meta.rfs && meta.rfs !== 'n.a.'
        ? meta.rfs
        : meta.rfs_year
          ? String(meta.rfs_year)
          : undefined;

    const landingStations = (meta.landing_points ?? []).map((lp) => lp.name);

    cables.push({
      id: item.id,
      name: meta.name || item.name,
      kind: 'subsea',
      lengthKm,
      ...(rfs ? { rfs } : {}),
      ...(meta.is_planned ? { isPlanned: true } : {}),
      ...(meta.owners && meta.owners !== 'n.a.' ? { owners: meta.owners } : {}),
      ...(meta.suppliers && meta.suppliers !== 'n.a.' ? { suppliers: meta.suppliers } : {}),
      ...(countrySet.size > 0 ? { countries: Array.from(countrySet) } : {}),
      ...(landingStations.length > 0 ? { landingStations } : {}),
      ...(meta.url ? { url: meta.url } : {}),
      ...(meta.notes ? { notes: meta.notes } : {}),
      stationCount: meta.landing_points?.length ?? 0,
      polylines,
    });

    // Stitch polylines belonging to THIS cable via quantized spatial key (~1.3 km tolerance)
    // so MultiLineString branch junctions inside a single system connect natively
    const cableVertexBuckets = new Map<string, number>();
    const cableInternalNodeIds: number[] = [];

    for (let pIdx = 0; pIdx < polylines.length; pIdx++) {
      const line = polylines[pIdx];
      let prevNodeId = -1;
      for (let i = 0; i < line.length; i++) {
        const [lon, lat] = line[i];
        const bucketKey = `${Math.round(lat * 85)}_${Math.round(lon * 85)}`;
        let curNodeId = cableVertexBuckets.get(bucketKey);
        if (curNodeId === undefined) {
          curNodeId = nodes.length;
          nodes.push({ id: curNodeId, lat, lon, kind: 'junction' });
          cableVertexBuckets.set(bucketKey, curNodeId);
          cableInternalNodeIds.push(curNodeId);
        }

        if (prevNodeId !== -1 && prevNodeId !== curNodeId) {
          const prevN = nodes[prevNodeId];
          const curN = nodes[curNodeId];
          const dist = Math.max(0.5, haversineKm(prevN.lon, prevN.lat, curN.lon, curN.lat));
          const latMs = (dist / 204.19) * 1.055 + 0.02;
          addUndirectedEdge(edges, prevNodeId, curNodeId, item.id, pIdx, dist, latMs, 'subsea');
        }
        prevNodeId = curNodeId;
      }
    }

    // Connect each of this cable's landing stations to its nearest internal node on this cable
    for (const lp of meta.landing_points ?? []) {
      const stationNodeId = stationNodeByTgId.get(lp.id);
      if (stationNodeId === undefined || cableInternalNodeIds.length === 0) continue;
      const stNode = nodes[stationNodeId];

      let bestNodeId = cableInternalNodeIds[0];
      let bestDist = Infinity;
      for (const nid of cableInternalNodeIds) {
        const cand = nodes[nid];
        const d = haversineKm(stNode.lon, stNode.lat, cand.lon, cand.lat);
        if (d < bestDist) {
          bestDist = d;
          bestNodeId = nid;
        }
      }

      if (bestDist <= 380) {
        const dist = Math.max(0.5, bestDist);
        const latMs = (dist / 204.19) * 1.055 + 0.04;
        addUndirectedEdge(edges, stationNodeId, bestNodeId, item.id, 0, dist, latMs, 'subsea');
      }
    }
  }

  // 4. Add 18 real-corridor Terrestrial Trunks connecting major IXP hubs
  for (const tr of TERRESTRIAL_TRUNKS) {
    const pts = tr.waypoints.map(([lon, lat]) => [normalizeLon(lon), round3(lat)] as Pt);
    let totalKm = 0;
    for (let i = 1; i < pts.length; i++) {
      totalKm += haversineKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    }
    cables.push({
      id: tr.id,
      name: tr.name,
      kind: 'terrestrial',
      lengthKm: Math.round(totalKm),
      rfs: tr.rfs,
      owners: tr.owners,
      countries: tr.countries,
      stationCount: 2,
      polylines: [pts],
    });

    const fNode = hubNodeMap.get(tr.from)!;
    const tNode = hubNodeMap.get(tr.to)!;
    let prev = fNode;
    for (let i = 1; i < pts.length; i++) {
      const cur =
        i === pts.length - 1
          ? tNode
          : (() => {
              const id = nodes.length;
              nodes.push({ id, lat: pts[i][1], lon: pts[i][0], kind: 'junction' });
              return id;
            })();
      const pN = nodes[prev];
      const cN = nodes[cur];
      const dist = Math.max(1, haversineKm(pN.lon, pN.lat, cN.lon, cN.lat));
      const latMs = (dist / 204.19) * 1.18 + 0.05;
      addUndirectedEdge(edges, prev, cur, tr.id, 0, dist, latMs, 'terrestrial');
      prev = cur;
    }
  }

  // 5. Connect nearby Landing Stations via Metro Backhaul (so adjacent coastal stations switch traffic cleanly)
  const stationNodeList = Array.from(stationNodeByTgId.values()).map((id) => nodes[id]);
  const stationEdgeSeen = new Set<string>();
  for (let i = 0; i < stationNodeList.length; i++) {
    const a = stationNodeList[i];
    const nearby: { b: GraphNode; d: number }[] = [];
    for (let j = 0; j < stationNodeList.length; j++) {
      if (i === j) continue;
      const b = stationNodeList[j];
      if (Math.abs(a.lat - b.lat) > 1.2 || Math.abs(a.lon - b.lon) > 1.5) continue;
      const d = haversineKm(a.lon, a.lat, b.lon, b.lat);
      if (d <= 115) nearby.push({ b, d });
    }
    nearby.sort((x, y) => x.d - y.d);
    for (const item of nearby.slice(0, 4)) {
      const lo = Math.min(a.id, item.b.id);
      const hi = Math.max(a.id, item.b.id);
      const pairKey = `${lo}_${hi}`;
      if (stationEdgeSeen.has(pairKey)) continue;
      stationEdgeSeen.add(pairKey);
      const latMs = item.d / 195 + 0.08;
      addUndirectedEdge(edges, lo, hi, `metro-s-${pairKey}`, 0, item.d, latMs, 'metro');
    }
  }

  // 6. Connect each of the 40 IXP Hubs to nearby Landing Stations via Metro Backhaul
  for (const hub of HUBS) {
    const hubNodeId = hubNodeMap.get(hub.id)!;
    const ranked = stationNodeList
      .map((st) => ({ st, d: haversineKm(hub.lon, hub.lat, st.lon, st.lat) }))
      .sort((a, b) => a.d - b.d);

    const within320 = ranked.filter((r) => r.d <= 320).slice(0, 10);
    const links = within320.length >= 2 ? within320 : ranked.filter((r) => r.d <= 950).slice(0, 4);

    for (const { st, d } of links) {
      const latMs = d / 195 + 0.08;
      addUndirectedEdge(edges, hubNodeId, st.id, `metro-h-${hub.id}`, 0, d, latMs, 'metro');
    }
  }

  // Add US Northwest overland link Seattle <-> Portland/San Francisco & Chicago <-> Salt Lake/West Coast if isolated
  const seaHubId = hubNodeMap.get('sea')!;
  const laxHubId = hubNodeMap.get('lax')!;
  const chiHubId = hubNodeMap.get('chi')!;
  const dfwHubId = hubNodeMap.get('dfw')!;
  const bogHubId = hubNodeMap.get('bog')!;
  const mexHubId = hubNodeMap.get('mex')!;
  const jnbHubId = hubNodeMap.get('jnb')!;
  // Ensure inland hubs connect seamlessly to coastal backbones cleanly via terrestrial/metro hops
  for (const [uId, vId, factor] of [
    [chiHubId, seaHubId, 1.25],
    [seaHubId, laxHubId, 1.22],
  ] as [number, number, number][]) {
    const uN = nodes[uId];
    const vN = nodes[vId];
    const d = haversineKm(uN.lon, uN.lat, vN.lon, vN.lat) * factor;
    addUndirectedEdge(edges, uId, vId, `metro-us-${uId}-${vId}`, 0, d, d / 195 + 0.12, 'metro');
  }

  // Ensure Bogotá, Mexico City, Johannesburg reach nearest coastal landing station even if > 950km
  for (const hId of [bogHubId, mexHubId, jnbHubId, dfwHubId]) {
    const hN = nodes[hId];
    const hasEdge = edges.some((e) => e.u === hId);
    if (!hasEdge) {
      const closest = stationNodeList
        .map((st) => ({ st, d: haversineKm(hN.lon, hN.lat, st.lon, st.lat) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const { st, d } of closest) {
        addUndirectedEdge(edges, hId, st.id, `metro-inland-${hId}`, 0, d * 1.15, (d * 1.15) / 195 + 0.1, 'metro');
      }
    }
  }

  const scenarioMap = computeScenarioCableMap(cables, SCENARIOS);
  const scenariosOut: Scenario[] = SCENARIOS.map((s) => ({
    ...s,
    cableIds: Array.from(scenarioMap.get(s.id) ?? []),
  }));

  const graph: Graph = { nodes, edges };

  const hubsJson = JSON.stringify(HUBS);
  const cablesJson = JSON.stringify(cables);
  const graphJson = JSON.stringify(graph);
  const scenariosJson = JSON.stringify(scenariosOut);

  fs.writeFileSync(path.join(OUT_DIR, 'hubs.json'), hubsJson);
  fs.writeFileSync(path.join(OUT_DIR, 'cables.json'), cablesJson);
  fs.writeFileSync(path.join(OUT_DIR, 'graph.json'), graphJson);
  fs.writeFileSync(path.join(OUT_DIR, 'scenarios.json'), scenariosJson);

  const totalJsonBytes =
    Buffer.byteLength(hubsJson) +
    Buffer.byteLength(cablesJson) +
    Buffer.byteLength(graphJson) +
    Buffer.byteLength(scenariosJson);

  const subseaCount = cables.filter((c) => c.kind === 'subsea').length;
  const terrCount = cables.filter((c) => c.kind === 'terrestrial').length;
  const stationCount = nodes.filter((n) => n.kind === 'station').length;

  console.log('--- Dataset Summary (TeleGeography Real Data) ---');
  console.log(`Hubs: ${HUBS.length}`);
  console.log(`Cables: ${cables.length} (${subseaCount} subsea, ${terrCount} terrestrial)`);
  console.log(`Stations: ${stationCount}`);
  console.log(`Graph: ${nodes.length} nodes, ${edges.length} directed edges`);
  console.log(`Total JSON size: ${(totalJsonBytes / 1024).toFixed(1)} KB (${(totalJsonBytes / (1024 * 1024)).toFixed(2)} MB)`);
  console.log('Scenarios:');
  for (const s of scenariosOut) {
    console.log(`  - ${s.label} (${s.id}): ${s.cableIds?.length ?? 0} cables`);
  }

  const cableById = new Map(cables.map((c) => [c.id, c]));
  const hubById = new Map(HUBS.map((h) => [h.id, h]));
  const endpointById = new Map<string, Hub>(hubById);
  const endpointNodeMap = new Map<string, number>(hubNodeMap);
  for (const n of nodes) {
    if (n.kind === 'station' && n.stationId) {
      endpointById.set(n.stationId, {
        id: n.stationId,
        code: n.countryCode ?? 'ST',
        name: n.label ?? 'Station',
        country: n.country ?? '',
        ixp: '',
        ixpNets: 0,
        lat: n.lat,
        lon: n.lon,
      });
      endpointNodeMap.set(n.stationId, n.id);
    }
  }

  const engine = new RoutingEngine({
    hubs: HUBS,
    cables,
    graph,
    scenarios: scenariosOut,
    scenarioCableMap: scenarioMap,
    cableById,
    hubById,
    endpointById,
    hubNodeMap,
    endpointNodeMap,
  });

  const baseRoute = engine.computeRoute('lon', 'tyo', new Set());
  const redSeaSet = scenarioMap.get('red-sea') ?? new Set();
  const rerouted = engine.computeRoute('lon', 'tyo', redSeaSet);
  const isolatedTest = engine.computeRoute('lon', 'tyo', new Set([...redSeaSet, ...(scenarioMap.get('transatlantic') ?? [])]));
  const naplesToPanama = engine.computeRoute('st:naples-fl-united-states', 'st:maria-chiquita-panama', new Set());
  console.log('Route Verification:');
  console.log(
    `  LON->TYO baseline: ${baseRoute.status} ${baseRoute.oneWayMs.toFixed(1)}ms one-way, ${baseRoute.rttMs.toFixed(1)}ms RTT, ${Math.round(baseRoute.totalKm)} km, ${baseRoute.hops.length} hops (${baseRoute.hops.map((h) => h.cableName).join(' -> ')})`,
  );
  console.log(
    `  LON->TYO Red Sea Cut: ${rerouted.status} ${rerouted.oneWayMs.toFixed(1)}ms one-way (+${(rerouted.oneWayMs - baseRoute.oneWayMs).toFixed(1)}ms), ${rerouted.rttMs.toFixed(1)}ms RTT, ${Math.round(rerouted.totalKm)} km, ${rerouted.hops.length} hops (${rerouted.hops.map((h) => h.cableName).join(' -> ')})`,
  );
  console.log(`  LON->TYO RedSea+Transatlantic: ${isolatedTest.status} (${isolatedTest.rttMs.toFixed(1)}ms RTT)`);
  console.log(`  Naples->Maria Chiquita: ${naplesToPanama.status} ${naplesToPanama.oneWayMs.toFixed(1)}ms (${Math.round(naplesToPanama.totalKm)} km, ${naplesToPanama.hops.map((h) => h.cableName).join(' -> ')})`);
}

generateAll();
