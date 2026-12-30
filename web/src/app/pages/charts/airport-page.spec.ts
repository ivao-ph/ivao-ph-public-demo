import { describe, expect, it } from 'vitest';

import { PHILIPPINE_AIRPORTS } from '../../shared/philippine-airports';
import { findAirport, readAirportView } from './airport-page';

describe('Airports page address', () => {
  it('finds an airport by code or part of its name', () => {
    expect(findAirport(' rpll ', PHILIPPINE_AIRPORTS)).toBe('RPLL');
    expect(findAirport('mactan', PHILIPPINE_AIRPORTS)).toBe('RPVM');
    expect(findAirport('KJFK', PHILIPPINE_AIRPORTS)).toBeNull();
    expect(findAirport('  ', PHILIPPINE_AIRPORTS)).toBeNull();
  });

  it('accepts only the tabs there are', () => {
    expect(readAirportView('gates')).toBe('gates');
    expect(readAirportView('other')).toBeNull();
    expect(readAirportView(null)).toBeNull();
  });
});
