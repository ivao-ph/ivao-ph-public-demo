import { MapPoint } from '../../../shared/airport-map/airport-map-data';

/** The new places of dragged spots that are not saved yet, by spot id. */
export type SpotMoves = ReadonlyMap<number, MapPoint>;

interface PlacedSpot {
  readonly id: number;
  readonly latitude: number;
  readonly longitude: number;
}

/** 6 decimals are about 10 cm: finer than anyone can drag. */
const COORDINATE_FACTOR = 1e6;

export function roundCoordinate(value: number): number {
  return Math.round(value * COORDINATE_FACTOR) / COORDINATE_FACTOR;
}

/** Adds the new place of a spot. A spot dragged back to its saved place is no longer moved. */
export function withMove(moves: SpotMoves, spot: PlacedSpot, [latitude, longitude]: MapPoint): SpotMoves {
  const place: MapPoint = [roundCoordinate(latitude), roundCoordinate(longitude)];
  const next = new Map(moves);
  if (place[0] === roundCoordinate(spot.latitude) && place[1] === roundCoordinate(spot.longitude)) {
    next.delete(spot.id);
  } else {
    next.set(spot.id, place);
  }
  return next;
}

export function withoutMove(moves: SpotMoves, id: number): SpotMoves {
  const next = new Map(moves);
  next.delete(id);
  return next;
}

/** Drops the moves of spots that no longer exist, which would make saving the others fail. */
export function keepExisting(moves: SpotMoves, spots: readonly { readonly id: number }[]): SpotMoves {
  const ids = new Set(spots.map((spot) => spot.id));
  return new Map([...moves].filter(([id]) => ids.has(id)));
}

export function roundPlace({ lat, lng }: { lat: number; lng: number }): MapPoint {
  return [roundCoordinate(lat), roundCoordinate(lng)];
}
