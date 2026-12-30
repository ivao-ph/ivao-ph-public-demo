import { describe, expect, it } from 'vitest';

import { SpotMoves, keepExisting, roundCoordinate, withMove, withoutMove } from './airport-parking-moves';

const SPOT = { id: 7, latitude: 14.5086001, longitude: 121.0197 };
const NONE: SpotMoves = new Map();

describe('unsaved moves of the parking map editor', () => {
  it('rounds coordinates to 6 decimals', () => {
    expect(roundCoordinate(121.01970049)).toBe(121.0197);
    expect(roundCoordinate(-0.12345678)).toBe(-0.123457);
  });

  it('keeps the last place of a spot and leaves the given moves alone', () => {
    const once = withMove(NONE, SPOT, [14.51, 121.02]);
    const twice = withMove(once, SPOT, [14.52, 121.0300004]);
    expect([...twice]).toEqual([[7, [14.52, 121.03]]]);
    expect(once.get(7)).toEqual([14.51, 121.02]);
    expect(NONE.size).toBe(0);
  });

  it('forgets a spot that is dragged back to its saved place', () => {
    const moved = withMove(NONE, SPOT, [14.51, 121.02]);
    expect(withMove(moved, SPOT, [14.5086, 121.0197]).size).toBe(0);
  });

  it('drops one move, or those of deleted spots', () => {
    const moves = withMove(withMove(NONE, SPOT, [14.51, 121.02]), { ...SPOT, id: 8 }, [14.53, 121.04]);
    expect([...withoutMove(moves, 7).keys()]).toEqual([8]);
    expect([...keepExisting(moves, [{ id: 7 }, { id: 9 }]).keys()]).toEqual([7]);
  });
});
