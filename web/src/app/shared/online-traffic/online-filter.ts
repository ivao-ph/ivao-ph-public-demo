import { OnlineAtcGroup, OnlinePilot } from '../../services/online-traffic.service';

/** Manila Control works the whole Philippine airspace, so it is listed for every airport. */
const AREA_CONTROL_PREFIX = 'RPHI_';

/** The flights from or to an airport; all of them without one. */
export function pilotsOf(pilots: readonly OnlinePilot[], icao: string): readonly OnlinePilot[] {
  return icao ? pilots.filter(({ departure, arrival }) => departure === icao || arrival === icao) : pilots;
}

/** The controllers of an airport and Manila Control; all of them without an airport. */
export function controllersOf(groups: readonly OnlineAtcGroup[], icao: string): readonly OnlineAtcGroup[] {
  if (!icao) {
    return groups;
  }
  return groups
    .map((group) => ({
      ...group,
      controllers: group.controllers.filter(
        ({ callsign }) => callsign.startsWith(`${icao}_`) || callsign.startsWith(AREA_CONTROL_PREFIX),
      ),
    }))
    .filter((group) => group.controllers.length > 0);
}
