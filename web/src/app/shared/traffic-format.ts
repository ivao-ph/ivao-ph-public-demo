/** Altitudes from here up are shown as flight levels. */
const TRANSITION_ALTITUDE_FT = 18000;

/** "FL340" from the transition altitude up, "2,500 ft" below it, "-" when unknown. */
export function formatAltitudeFt(altitudeFt: number | null): string {
  if (altitudeFt === null) {
    return '-';
  }
  if (altitudeFt >= TRANSITION_ALTITUDE_FT) {
    return `FL${String(Math.round(altitudeFt / 100)).padStart(3, '0')}`;
  }
  return `${Math.max(0, altitudeFt).toLocaleString('en-US')} ft`;
}

/** "1h 05m" for the time a controller has been online. */
export function formatOnlineTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`;
}
