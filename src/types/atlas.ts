export type CableKind = 'subsea' | 'terrestrial';

export interface Hub {
  id: string;
  code: string;
  name: string;
  country: string;
  ixp: string;
  ixpNets: number;
  lat: number;
  lon: number;
}

export interface Cable {
  id: string;
  name: string;
  kind: CableKind;
  lengthKm: number;
  rfs?: string;
  isPlanned?: boolean;
  owners?: string;
  suppliers?: string;
  countries?: string[];
  landingStations?: string[];
  url?: string;
  notes?: string;
  stationCount?: number;
  polylines: [number, number][][]; // [lon, lat] points
}

export interface GraphNode {
  id: number;
  lat: number;
  lon: number;
  kind: 'hub' | 'station' | 'junction';
  label?: string;
  cityId?: string;
  stationId?: string;
  country?: string;
  countryCode?: string;
}

export interface GraphEdge {
  u: number;
  v: number;
  cableId: string;
  polyIndex: number;
  distKm: number;
  latencyMs: number;
  kind: CableKind | 'metro';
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
  corridor: [number, number][]; // primary polygon; antimeridian split supported via corridors
  corridors?: [number, number][][];
  cableIds?: string[]; // precomputed or computed at load
}

export interface Hop {
  cableId: string;
  cableName: string;
  kind: CableKind | 'metro';
  ms: number;
  cumulativeMs: number;
  distKm: number;
  canSever: boolean;
  startFraction: number;
  endFraction: number;
}

export interface RouteSegmentSpeed {
  fraction: number;
  effectiveKmS: number;
}

export interface Route {
  status: 'ok' | 'isolated';
  fromHub: Hub;
  toHub: Hub;
  oneWayMs: number;
  rttMs: number;
  totalKm: number;
  effectiveVelocityKmS: number;
  percentC: number;
  hops: Hop[];
  cableIds: string[];
  sampledRoute: [number, number][];
  segmentSpeeds: RouteSegmentSpeed[];
  reason?: 'severed' | 'no-link';
}

export type StatLayer = 'stations' | 'subsea' | 'ixps' | 'terrestrial';

export interface NetworkStats {
  totalStations: number;
  totalSubsea: number;
  totalIxps: number;
  totalTerrestrial: number;
  severedStations: number;
  severedSubsea: number;
  isolatedIxps: number;
  severedTerrestrial: number;
}

export interface AtlasDataset {
  hubs: Hub[];
  stations?: Hub[];
  cables: Cable[];
  graph: Graph;
  scenarios: Scenario[];
  scenarioCableMap: Map<string, Set<string>>;
  cableById: Map<string, Cable>;
  hubById: Map<string, Hub>;
  endpointById?: Map<string, Hub>;
  hubNodeMap: Map<string, number>;
  endpointNodeMap?: Map<string, number>;
}
