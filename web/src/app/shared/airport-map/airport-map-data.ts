/** A point as [latitude, longitude]. */
export type MapPoint = [number, number];

export interface MapLabel {
  readonly name: string;
  readonly at: MapPoint;
}

/**
 * The drawn map of one airport: a file of web/public/airport-maps, made from OpenStreetMap data by
 * backend/scripts/generate-airport-maps.js. Every Philippine airport has one; the lists of a small one can be empty.
 */
export interface AirportMapData {
  readonly position: MapPoint;
  /** Width in metres. */
  readonly runways: readonly { readonly width: number; readonly line: MapPoint[] }[];
  readonly taxiways: readonly { readonly lane?: boolean; readonly line: MapPoint[] }[];
  readonly aprons: readonly MapPoint[][];
  readonly terminals: readonly { readonly name: string; readonly outline: MapPoint[] }[];
  readonly holdingPositions: readonly MapPoint[];
  readonly runwayLabels: readonly MapLabel[];
  /** The "main" labels also show when the map is zoomed out. */
  readonly taxiwayLabels: readonly (MapLabel & { readonly main?: boolean })[];
}

export const airportMapUrl = (icao: string): string => `airport-maps/${icao}.json`;
