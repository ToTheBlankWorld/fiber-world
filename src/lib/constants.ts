export const PRODUCT_NAME = 'Open Fiber Atlas';
export const WORDMARK_LINES = ['Open', 'Fiber', 'Atlas'] as const;

export const DEFAULT_ORIGIN_ID = 'lon';
export const DEFAULT_DEST_ID = 'tyo';

export const SPEED_OF_LIGHT_KM_S = 299792.458;
export const FIBER_REF_KM_S = 204.19; // c / 1.4682 in thousands km/s (~204k km/s)
export const OVERHEAD_FACTOR = 1.055;

export const ROUTE_PRESETS: ReadonlyArray<{ from: string; to: string; label: string }> = [
  { from: 'lon', to: 'tyo', label: 'LON → TYO' },
  { from: 'nyc', to: 'sin', label: 'NYC → SIN' },
  { from: 'fra', to: 'syd', label: 'FRA → SYD' },
  { from: 'sao', to: 'tyo', label: 'SAO → TYO' },
];

export const GLOBE_RADIUS = 1;
export const CABLE_RADIUS = 1.0022;
export const ROUTE_RADIUS = 1.0044;
export const STATION_RADIUS = 1.0028;
export const HUB_RADIUS = 1.0034;
