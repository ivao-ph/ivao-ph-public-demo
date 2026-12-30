import { PhilippineAirport } from '../philippine-airports';

/** The tabs a lounge can have; the id is the `view` in the address. */
export const AIRPORT_VIEW_LABELS = {
  sceneries: 'FS Sceneries',
  online: 'Online Pilots & ATCs',
  charts: 'Charts',
  weather: 'Weather',
  notams: 'NOTAMs',
  airport: 'Airport',
} as const;

export type AirportView = keyof typeof AIRPORT_VIEW_LABELS;

/** The tab named in an address; null for one that the page does not have. */
export function readAirportView(value: string | null, views: readonly AirportView[]): AirportView | null {
  return views.find((view) => view === value) ?? null;
}

/** The airport of a typed code or part of a name; the first one by code when several fit. Null when none does. */
export function findAirport(typed: string, airports: readonly PhilippineAirport[]): string | null {
  const text = typed.trim().toLowerCase();
  if (!text) {
    return null;
  }
  const byCode = airports.find((airport) => airport.icao.toLowerCase() === text);
  return (byCode ?? airports.find((airport) => airport.name.toLowerCase().includes(text)))?.icao ?? null;
}

/** The tabs that the Airports page had, when it still showed one airport, and where they are now. */
const FORMER_VIEWS: Readonly<Record<string, AirportView>> = {
  map: 'airport',
  charts: 'charts',
  weather: 'weather',
  notams: 'notams',
  gates: 'airport',
  scenery: 'sceneries',
};

/** The address parameters on the Pilot's Lounge for a link to a tab that the Airports page (first called Charts) had. */
export function formerAirportLink(
  params: Readonly<Record<string, string | undefined>>,
  fragment: string | null,
): { icao?: string; view: AirportView } {
  // Links from before that page had tabs lead to an airport's heading: /charts#airport-RPLL.
  const icao = params['icao'] ?? fragment?.match(/^airport-([A-Z]{4})$/)?.[1];
  const view = FORMER_VIEWS[params['view'] ?? ''] ?? 'charts';
  return icao ? { icao, view } : { view };
}
