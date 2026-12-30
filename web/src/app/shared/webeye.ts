/** IVAO Webeye, the live map of the whole IVAO network. */
const WEBEYE_URL = 'https://webeye.ivao.aero/';

/** Where the map opens when no flight or controller is followed: the Philippines. */
const PHILIPPINES: MapPosition = { latitude: 12.5, longitude: 122 };
const PHILIPPINES_ZOOM = 6;
/** The zoom Webeye itself uses for a flight. */
const TRACK_ZOOM = 8;

export interface MapPosition {
  readonly latitude: number;
  readonly longitude: number;
}

/** What to follow: a pilot by callsign, or a controller by IVAO session id. */
export interface WebeyeTarget {
  readonly callsign?: string | null;
  readonly atcId?: string | null;
}

function viewQuery(position: MapPosition, zoom: number): string {
  return new URLSearchParams({ center: `${position.longitude};${position.latitude}`, zoom: String(zoom) }).toString();
}

/** The full Webeye website, with its own menu. It only follows a target for somebody logged in to Webeye. */
export function webeyeUrl({ callsign, atcId }: WebeyeTarget): string {
  let query = viewQuery(PHILIPPINES, PHILIPPINES_ZOOM);
  if (callsign) {
    query = new URLSearchParams({ callsign }).toString();
  } else if (atcId && /^\d+$/.test(atcId)) {
    query = new URLSearchParams({ atcId }).toString();
  }
  return `${WEBEYE_URL}?${query}`;
}

/**
 * Webeye's map without its menu, to show inside a page. It is given a position and not a callsign, because Webeye finds a
 * callsign only for somebody logged in to Webeye, and shows everybody else the whole world.
 */
export function webeyeMapUrl(position: MapPosition | null): string {
  return `${WEBEYE_URL}map?${position ? viewQuery(position, TRACK_ZOOM) : viewQuery(PHILIPPINES, PHILIPPINES_ZOOM)}`;
}
