import { describe, expect, it } from 'vitest';

import { greatCircle, routeLines } from './route-line';

const MANILA = { icao: 'RPLL', latitude: 14.5, longitude: 121 };
const DAVAO = { icao: 'RPMD', latitude: 7.1, longitude: 125.6 };
const LOS_ANGELES = { icao: 'KLAX', latitude: 33.9, longitude: -118.4 };

describe('route line', () => {
  it('draws the path flown up to the aircraft, and a direct line ahead', () => {
    const lines = routeLines(
      {
        sessionId: 1,
        path: [
          [14.5, 121],
          [13, 122],
        ],
        departure: MANILA,
        arrival: DAVAO,
      },
      [12, 122.5],
    );
    expect(lines.flown).toEqual([
      [14.5, 121],
      [13, 122],
      [12, 122.5],
    ]);
    expect(lines.direct).toHaveLength(1);
    expect(lines.direct[0][0][0]).toBeCloseTo(12);
    expect(lines.direct[0].at(-1)?.[1]).toBeCloseTo(125.6);
  });

  it('draws direct lines both ways without a flown path, and nothing without a flight plan', () => {
    const route = { sessionId: 1, path: [], departure: MANILA, arrival: DAVAO };
    expect(routeLines(route, [12, 122.5]).direct).toHaveLength(2);
    expect(routeLines({ ...route, departure: null, arrival: null }, [12, 122.5])).toEqual({ flown: [], direct: [] });
  });

  it('keeps a line over the Pacific in one piece', () => {
    const [line] = routeLines({ sessionId: 1, path: [], departure: null, arrival: LOS_ANGELES }, [14.5, 121]).direct;
    line.slice(1).forEach(([, lon], index) => expect(Math.abs(lon - line[index][1])).toBeLessThan(10));
    expect(line.at(-1)?.[1]).toBeCloseTo(241.6);
  });

  it('makes a line of an airport to itself', () => {
    expect(greatCircle([14.5, 121], [14.5, 121])).toHaveLength(2);
  });
});
