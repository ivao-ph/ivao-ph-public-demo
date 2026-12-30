import { describe, expect, it } from 'vitest';

import { OnlineAtc, OnlinePilot } from '../../services/online-traffic.service';
import { controllersOf, pilotsOf } from './online-filter';

const pilot = (callsign: string, departure: string, arrival: string) =>
  ({ callsign, departure, arrival }) as OnlinePilot;
const group = (country: string, ...callsigns: string[]) => ({
  country,
  controllers: callsigns.map((callsign) => ({ callsign }) as OnlineAtc),
});

describe('online lists of an airport', () => {
  const pilots = [pilot('PAL1', 'RPLL', 'RPVM'), pilot('CEB2', 'RPMD', 'RPLL'), pilot('APG3', 'RPVM', 'RPMD')];
  const groups = [group('Philippines', 'RPHI_CTR', 'RPLL_TWR', 'RPVM_TWR'), group('Japan', 'RJTT_TWR')];

  it('keeps everyone without an airport', () => {
    expect(pilotsOf(pilots, '')).toBe(pilots);
    expect(controllersOf(groups, '')).toBe(groups);
  });

  it('keeps the flights from or to the airport', () => {
    expect(pilotsOf(pilots, 'RPLL').map(({ callsign }) => callsign)).toEqual(['PAL1', 'CEB2']);
  });

  it('keeps the controllers of the airport and Manila Control', () => {
    expect(controllersOf(groups, 'RPLL')).toEqual([group('Philippines', 'RPHI_CTR', 'RPLL_TWR')]);
    expect(controllersOf([groups[1]], 'RPLL')).toEqual([]);
  });
});
