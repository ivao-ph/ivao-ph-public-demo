import { MapPoint } from '../airport-map/airport-map-data';

/** An airport of the world, as GET /api/airport-traffic/flights/:sessionId/route returns it. */
export interface AirportPoint {
  readonly icao: string;
  readonly latitude: number;
  readonly longitude: number;
}

/** The route of a flight on the map. */
export interface FlightRoute {
  readonly sessionId: number;
  /** The path flown so far, in the order flown; empty when IVAO does not give it. */
  readonly path: readonly MapPoint[];
  readonly departure: AirportPoint | null;
  readonly arrival: AirportPoint | null;
}

export interface RouteLines {
  /** The path really flown. */
  readonly flown: MapPoint[];
  /** Shortest lines for the parts that are not known: ahead, and back to the departure without a flown path. */
  readonly direct: MapPoint[][];
}

const STEPS = 64;
const RADIANS = Math.PI / 180;

/** The shortest line between two points over the globe, which is a curve on the map. */
export function greatCircle([fromLat, fromLon]: MapPoint, [toLat, toLon]: MapPoint): MapPoint[] {
  const vector = (lat: number, lon: number): number[] => [
    Math.cos(lat * RADIANS) * Math.cos(lon * RADIANS),
    Math.cos(lat * RADIANS) * Math.sin(lon * RADIANS),
    Math.sin(lat * RADIANS),
  ];
  const from = vector(fromLat, fromLon);
  const to = vector(toLat, toLon);
  const angle = Math.acos(Math.min(1, Math.max(-1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])));
  if (angle < 1e-6 || Math.PI - angle < 1e-6) {
    return [
      [fromLat, fromLon],
      [toLat, toLon],
    ];
  }

  return Array.from({ length: STEPS + 1 }, (_, step): MapPoint => {
    const share = step / STEPS;
    const a = Math.sin((1 - share) * angle) / Math.sin(angle);
    const b = Math.sin(share * angle) / Math.sin(angle);
    const [x, y, z] = from.map((value, index) => a * value + b * to[index]);
    return [Math.atan2(z, Math.hypot(x, y)) / RADIANS, Math.atan2(y, x) / RADIANS];
  });
}

/** Keeps a line in one piece where it crosses the 180th meridian. It starts beside `start`. */
function unbroken(points: readonly MapPoint[], start: number): MapPoint[] {
  let previous = start;
  return points.map(([lat, lon]): MapPoint => {
    previous = lon + 360 * Math.round((previous - lon) / 360);
    return [lat, previous];
  });
}

/** The lines to draw for a flight that is at `position` now. */
export function routeLines({ path, departure, arrival }: FlightRoute, position: MapPoint): RouteLines {
  // Backwards from the aircraft, so that end of the line is where the aircraft is drawn.
  const back = (points: readonly MapPoint[]): MapPoint[] => unbroken([...points].reverse(), position[1]).reverse();
  const direct: MapPoint[][] = [];
  if (path.length === 0 && departure) {
    direct.push(back(greatCircle([departure.latitude, departure.longitude], position)));
  }
  if (arrival) {
    direct.push(unbroken(greatCircle(position, [arrival.latitude, arrival.longitude]), position[1]));
  }
  return { flown: path.length > 0 ? back([...path, position]) : [], direct };
}
