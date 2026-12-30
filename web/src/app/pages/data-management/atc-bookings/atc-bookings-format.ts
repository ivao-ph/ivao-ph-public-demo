/** One booking, as returned by GET /api/data-management/atc-bookings. */
export interface AtcBooking {
  readonly id: number;
  readonly position: string;
  readonly frequency_name: string;
  readonly frequency: number | null;
  readonly name: string | null;
  readonly vid: string;
  readonly rating: string;
  readonly division: string;
  readonly start_at: string;
  readonly end_at: string;
  readonly type: 'training' | 'exam' | null;
  readonly voice: boolean;
  readonly booked_at: string | null;
}

/** One booking as shown in the table. */
export interface AtcBookingRow {
  readonly id: number;
  readonly status: 'Now' | 'Upcoming' | 'Ended';
  readonly position: string;
  readonly frequencyName: string;
  readonly frequency: string;
  readonly controller: string;
  readonly vid: string;
  readonly rating: string;
  readonly date: string;
  readonly zulu: string;
  readonly pht: string;
  readonly duration: string;
  readonly type: string;
  readonly voice: string;
  readonly division: string;
  readonly bookedAt: string;
}

const NO_VALUE = '-';
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Philippine Time is UTC+8 all year (no daylight saving). */
const PHT_OFFSET_MS = 8 * 60 * MINUTE_MS;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Remembers the clock choice in this browser, for ATC Bookings and ATC Session Lookup. */
const CLOCK_KEY = 'ivao_atc_bookings_clock_v1';

export function readClockChoice(): boolean {
  try {
    return localStorage.getItem(CLOCK_KEY) === '12h';
  } catch {
    return false;
  }
}

export function saveClockChoice(is12h: boolean): void {
  try {
    localStorage.setItem(CLOCK_KEY, is12h ? '12h' : '24h');
  } catch {
    // Not remembered, then.
  }
}

const two = (value: number): string => String(value).padStart(2, '0');

/** A moment as the clock in the Philippines: read it with the getUTC... functions. */
export const inPhilippines = (moment: number): Date => new Date(moment + PHT_OFFSET_MS);
const clock = (date: Date, separator = ':'): string =>
  `${two(date.getUTCHours())}${separator}${two(date.getUTCMinutes())}`;
/** "1205Z" */
export const zuluTime = (date: Date): string => `${clock(date, '')}Z`;
/** "20:05", or "8:05 PM" on a 12-hour clock. Only for Philippine time: Zulu time is always 24-hour. */
export const phtTime = (date: Date, is12h: boolean): string => {
  const hours = date.getUTCHours();
  return is12h ? `${hours % 12 || 12}:${two(date.getUTCMinutes())} ${hours < 12 ? 'AM' : 'PM'}` : clock(date);
};
const shortDate = (date: Date): string => `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
export const fullDate = (date: Date): string => `${shortDate(date)} ${date.getUTCFullYear()}`;

/** "20:05" (or "8:05 PM") on the clock in the Philippines. */
export function phtClock(moment: string, is12h = false): string {
  return phtTime(inPhilippines(Date.parse(moment)), is12h);
}

/** "28 Dec 2026, 21:14" in the Philippines. */
export function phtDateTime(moment: string, is12h = false): string {
  const date = inPhilippines(Date.parse(moment));
  return `${fullDate(date)}, ${phtTime(date, is12h)}`;
}

/** "3 h", "2 h 30 min" or "45 min" */
export function durationText(milliseconds: number): string {
  const minutes = Math.round(milliseconds / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  return [hours > 0 ? `${hours} h` : '', minutes % 60 > 0 ? `${minutes % 60} min` : ''].filter(Boolean).join(' ');
}

export function toBookingRow(booking: AtcBooking, now: number, is12h = false): AtcBookingRow {
  const start = Date.parse(booking.start_at);
  const end = Date.parse(booking.end_at);
  const zuluStart = new Date(start);
  const phtStart = inPhilippines(start);
  // Before 08:00 in the Philippines it is still the day before in Zulu time.
  const zuluDay = zuluStart.getUTCDate() === phtStart.getUTCDate() ? '' : `${shortDate(zuluStart)} `;
  return {
    id: booking.id,
    status: end <= now ? 'Ended' : start <= now ? 'Now' : 'Upcoming',
    position: booking.position,
    frequencyName: booking.frequency_name || NO_VALUE,
    frequency: booking.frequency?.toFixed(3) ?? NO_VALUE,
    controller: booking.name || NO_VALUE,
    vid: booking.vid || NO_VALUE,
    rating: booking.rating || NO_VALUE,
    date: `${WEEKDAYS[phtStart.getUTCDay()]}, ${fullDate(phtStart)}`,
    zulu: `${zuluDay}${zuluTime(zuluStart)}-${zuluTime(new Date(end))}`,
    pht: [phtStart, inPhilippines(end)].map((date) => phtTime(date, is12h)).join(is12h ? ' - ' : '-'),
    duration: durationText(end - start) || NO_VALUE,
    type: booking.type === 'training' ? 'Training' : booking.type === 'exam' ? 'Exam' : '',
    voice: booking.voice ? 'Yes' : 'No',
    division: booking.division || NO_VALUE,
    bookedAt: booking.booked_at ? phtDateTime(booking.booked_at, is12h) : NO_VALUE,
  };
}

/** The search box: every word that was typed must be somewhere in the row. */
export function matchesSearch(row: AtcBookingRow, search: string): boolean {
  const text = Object.entries(row)
    .filter(([key]) => key !== 'id')
    .map(([, value]) => value)
    .join(' ')
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** What to say about the days (UTC, "2027-01-03") that IVAO gave no answer for; empty when there are none. */
export function failedDaysText(days: readonly string[]): string {
  if (days.length === 0) {
    return '';
  }
  const names = days.slice(0, 3).map((day) => fullDate(new Date(`${day}T00:00:00Z`)));
  const more = days.length - names.length;
  const list = `${names.join(', ')}${more > 0 ? ` and ${more} more ${more === 1 ? 'day' : 'days'}` : ''}`;
  return `IVAO did not answer for ${list}, so bookings of ${days.length === 1 ? 'that day' : 'those days'} may be missing. Press Refresh to try again.`;
}

/** The Zulu time of a Philippine time: "20:00" is "1200Z". */
export function zuluOf(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  return `${two((hours + 16) % 24)}${two(minutes)}Z`;
}

/** A chosen time as shown: "20:00", or "8:00 PM" on a 12-hour clock. */
export function timeLabel(time: string, is12h: boolean): string {
  return phtTime(new Date(`1970-01-01T${time}:00Z`), is12h);
}

/** The next automatic posts for daily times in the Philippines: "Thu, 31 Dec, 08:00 PHT (0000Z)". */
export function nextPosts(times: readonly string[], now: number, count: number, is12h = false): string[] {
  const today = Math.floor((now + PHT_OFFSET_MS) / DAY_MS) * DAY_MS - PHT_OFFSET_MS;
  const moments: number[] = [];
  for (let day = 0; day <= count; day += 1) {
    for (const time of times) {
      const [hours, minutes] = time.split(':').map(Number);
      moments.push(today + day * DAY_MS + (hours * 60 + minutes) * MINUTE_MS);
    }
  }
  return moments
    .filter((moment) => moment > now)
    .sort((a, b) => a - b)
    .slice(0, count)
    .map((moment) => {
      const date = inPhilippines(moment);
      return `${WEEKDAYS[date.getUTCDay()]}, ${shortDate(date)}, ${phtTime(date, is12h)} PHT (${zuluOf(clock(date))})`;
    });
}
