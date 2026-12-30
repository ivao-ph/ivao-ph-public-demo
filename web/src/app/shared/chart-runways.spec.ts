import { describe, expect, it } from 'vitest';

import { chartFitsRunway, chartRunways } from './chart-runways';

describe('chart runways', () => {
  it('reads the runways of a chart name', () => {
    expect(chartRunways('ILS RWY 06')).toEqual(['06']);
    expect(chartRunways('STAR RWY 06/24')).toEqual(['06', '24']);
    expect(chartRunways('RNP Y Runway 04L')).toEqual(['04L']);
    expect(chartRunways('ILS RWY 04L/R')).toEqual(['04L', '04R']);
    expect(chartRunways('SID RWYS 04R AND 04L (CAB2R)')).toEqual(['04R', '04L']);
    expect(chartRunways('VOR RWY13')).toEqual(['13']);
  });

  it('finds none where none is named', () => {
    expect(chartRunways('Aerodrome Chart 2026')).toEqual([]);
    expect(chartRunways('RWY 99')).toEqual([]);
    expect(chartRunways('Runway lighting 06')).toEqual([]);
  });

  it('keeps charts without a runway and charts of the whole pair', () => {
    expect(chartFitsRunway('Aerodrome Chart', '06')).toBe(true);
    expect(chartFitsRunway('ILS RWY 06', '06')).toBe(true);
    expect(chartFitsRunway('ILS RWY 24', '06')).toBe(false);
    expect(chartFitsRunway('SID RWY 04', '04L')).toBe(true);
    expect(chartFitsRunway('ILS RWY 04R', '04L')).toBe(false);
  });
});
