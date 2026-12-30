import { AirportParkingSpot, standTypeLabel, standUseLabel } from '../airport-parking';

export interface GateGroup {
  readonly label: string;
  readonly spots: readonly AirportParkingSpot[];
}

const TYPE_GROUPS = [
  { type: 'GATE', label: 'Terminal gates' },
  { type: 'PARKING_STAND', label: 'Parking stands' },
  { type: 'HANGAR', label: 'Hangars' },
];

const compare = (left: string, right: string): number => left.localeCompare(right, undefined, { numeric: true });

/**
 * The spots whose name and terminal have every typed word (all of them when nothing is typed), in the order given: those
 * of each terminal first, then the others by type.
 */
export function groupGates(typed: string, spots: readonly AirportParkingSpot[]): GateGroup[] {
  const words = typed.trim().toLowerCase().split(/\s+/);
  const found = spots.filter((spot) => {
    const text = `${spot.stand_name ?? ''} ${spot.terminal_name ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const terminals = [...new Set(found.map((spot) => spot.terminal_name ?? ''))].filter(Boolean).sort(compare);
  const others = found.filter((spot) => !spot.terminal_name);
  return [
    ...terminals.map((label) => ({ label, spots: found.filter((spot) => spot.terminal_name === label) })),
    ...TYPE_GROUPS.map(({ type, label }) => ({ label, spots: others.filter((spot) => spot.stand_type === type) })),
  ].filter((group) => group.spots.length > 0);
}

/** The spot that Enter chooses: "11" is gate 11 rather than 110, which may be listed before it. */
export function bestGate(typed: string, spots: readonly AirportParkingSpot[]): AirportParkingSpot | undefined {
  const text = typed.trim().toLowerCase();
  const name = (spot: AirportParkingSpot): string => (spot.stand_name ?? '').toLowerCase();
  return (
    spots.find((spot) => name(spot) === text) ??
    spots.find((spot) => name(spot).split(/\s+/).includes(text)) ??
    spots[0]
  );
}

/** Tells spots of the same name apart: "Parking Stand, Cargo, size C". */
export function gateDetails(spot: AirportParkingSpot): string {
  return [standTypeLabel(spot.stand_type), standUseLabel(spot.shown_use), spot.shown_size && `size ${spot.shown_size}`]
    .filter(Boolean)
    .join(', ');
}
