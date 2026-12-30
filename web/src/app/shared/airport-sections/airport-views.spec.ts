import { describe, expect, it } from 'vitest';

import { PHILIPPINE_AIRPORTS } from '../philippine-airports';
import { findAirport, formerAirportLink, readAirportView } from './airport-views';

describe('address of a lounge', () => {
  it('finds an airport by code or part of its name', () => {
    expect(findAirport(' rpll ', PHILIPPINE_AIRPORTS)).toBe('RPLL');
    expect(findAirport('mactan', PHILIPPINE_AIRPORTS)).toBe('RPVM');
    expect(findAirport('KJFK', PHILIPPINE_AIRPORTS)).toBeNull();
    expect(findAirport('  ', PHILIPPINE_AIRPORTS)).toBeNull();
  });

  it('accepts only the tabs that the page has', () => {
    expect(readAirportView('airport', ['charts', 'airport'])).toBe('airport');
    expect(readAirportView('online', ['charts', 'airport'])).toBeNull();
    expect(readAirportView(null, ['charts'])).toBeNull();
  });

  it('leads the links of the former Airports and Charts pages to their tab', () => {
    expect(formerAirportLink({ icao: 'RPLL', view: 'gates' }, null)).toEqual({ icao: 'RPLL', view: 'airport' });
    expect(formerAirportLink({ icao: 'RPVM', view: 'map' }, null)).toEqual({ icao: 'RPVM', view: 'airport' });
    expect(formerAirportLink({ icao: 'RPVM', view: 'scenery' }, null)).toEqual({ icao: 'RPVM', view: 'sceneries' });
    expect(formerAirportLink({ view: 'weather' }, null)).toEqual({ view: 'weather' });
    expect(formerAirportLink({}, 'airport-RPLC')).toEqual({ icao: 'RPLC', view: 'charts' });
    expect(formerAirportLink({}, null)).toEqual({ view: 'charts' });
  });
});
