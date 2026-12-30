import { PhilippineAirport } from '../philippine-airports';

export interface AirportGroup {
  readonly label: string;
  readonly airports: readonly PhilippineAirport[];
}

/** The airports whose code or name has the typed text (all of them when it is empty), the international ones first. */
export function groupAirports(typed: string, airports: readonly PhilippineAirport[]): AirportGroup[] {
  const text = typed.trim().toLowerCase();
  const found = airports.filter(
    ({ icao, name }) => icao.toLowerCase().includes(text) || name.toLowerCase().includes(text),
  );
  const isInternational = ({ name }: PhilippineAirport): boolean => name.includes('International');
  return [
    { label: 'International airports', airports: found.filter(isInternational) },
    { label: 'Other airports', airports: found.filter((airport) => !isInternational(airport)) },
  ].filter((group) => group.airports.length > 0);
}

/** The text before, in and after the first match of what was typed; the whole text alone when it has none. */
export function splitMatch(text: string, typed: string): string[] {
  const search = typed.trim().toLowerCase();
  const start = search ? text.toLowerCase().indexOf(search) : -1;
  const end = start + search.length;
  return start < 0 ? [text] : [text.slice(0, start), text.slice(start, end), text.slice(end)];
}
