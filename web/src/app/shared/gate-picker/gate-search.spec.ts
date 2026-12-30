import { describe, expect, it } from 'vitest';

import { AirportParkingSpot } from '../airport-parking';
import { bestGate, gateDetails, groupGates } from './gate-search';

const spot = (stand_name: string, stand_type: string, terminal_name: string | null = null): AirportParkingSpot =>
  ({ stand_name, stand_type, terminal_name, shown_use: null, shown_size: null }) as AirportParkingSpot;

const SPOTS = [
  spot('71', 'PARKING_STAND'),
  spot('Lufthansa', 'HANGAR'),
  spot('T3 Dom G 110', 'PARKING_STAND', 'Terminal 3'),
  spot('T3 Dom G 11', 'PARKING_STAND', 'Terminal 3'),
  spot('Terminal 1 G 1', 'PARKING_STAND', 'Terminal 1'),
  spot('9', 'GATE'),
];

describe('gate field', () => {
  it('lists every spot before anything is typed: by terminal, then by type', () => {
    expect(groupGates('', SPOTS).map(({ label, spots }) => [label, spots.length])).toEqual([
      ['Terminal 1', 1],
      ['Terminal 3', 2],
      ['Terminal gates', 1],
      ['Parking stands', 1],
      ['Hangars', 1],
    ]);
  });

  it('narrows the list by the words of the name and the terminal', () => {
    const names = (typed: string) =>
      groupGates(typed, SPOTS).flatMap((group) => group.spots.map((item) => item.stand_name));
    expect(names(' LUFT ')).toEqual(['Lufthansa']);
    expect(names('terminal 3 110')).toEqual(['T3 Dom G 110']);
    expect(names('Z9')).toEqual([]);
  });

  it('marks the gate of exactly the typed number', () => {
    expect(bestGate('11', SPOTS.slice(2))?.stand_name).toBe('T3 Dom G 11');
    expect(bestGate('luft', [SPOTS[1]])?.stand_name).toBe('Lufthansa');
    expect(bestGate('x', [])).toBeUndefined();
  });

  it('describes a spot by what is known', () => {
    expect(gateDetails(SPOTS[0])).toBe('Parking Stand');
    expect(gateDetails({ ...SPOTS[0], shown_use: 'CARGO', shown_size: 'C' })).toBe('Parking Stand, Cargo, size C');
  });
});
