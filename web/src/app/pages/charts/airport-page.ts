import { PhilippineAirport } from '../../shared/philippine-airports';

/** The tabs of the Airports page, in order; the id is the `view` in the address. */
export const AIRPORT_VIEWS = [
  { id: 'map', label: 'Map' },
  { id: 'charts', label: 'Charts' },
  { id: 'weather', label: 'Weather' },
  { id: 'notams', label: 'NOTAMs' },
  { id: 'gates', label: 'Gates' },
  { id: 'scenery', label: 'Scenery' },
] as const;

export type AirportView = (typeof AIRPORT_VIEWS)[number]['id'];

export function readAirportView(value: string | null): AirportView | null {
  return AIRPORT_VIEWS.find(({ id }) => id === value)?.id ?? null;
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
