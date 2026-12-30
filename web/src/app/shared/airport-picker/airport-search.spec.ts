import { describe, expect, it } from 'vitest';

import { PHILIPPINE_AIRPORTS } from '../philippine-airports';
import { groupAirports, splitMatch } from './airport-search';

describe('airport field', () => {
  it('lists every airport before anything is typed, the international ones first', () => {
    const groups = groupAirports('', PHILIPPINE_AIRPORTS);
    expect(groups.map((group) => group.label)).toEqual(['International airports', 'Other airports']);
    expect(groups.flatMap((group) => group.airports)).toHaveLength(PHILIPPINE_AIRPORTS.length);
    expect(groups[0].airports.map((airport) => airport.icao)).toContain('RPLL');
  });

  it('narrows the list by code or name and marks the match', () => {
    const codes = (typed: string) =>
      groupAirports(typed, PHILIPPINE_AIRPORTS).flatMap((group) => group.airports.map((airport) => airport.icao));
    expect(codes(' CEB ')).toEqual(['RPVM']);
    expect(codes('rpuo')).toEqual(['RPUO']);
    expect(codes('KJFK')).toEqual([]);
    expect(splitMatch('Mactan Cebu', 'ceb')).toEqual(['Mactan ', 'Ceb', 'u']);
    expect(splitMatch('Mactan Cebu', '')).toEqual(['Mactan Cebu']);
  });
});
