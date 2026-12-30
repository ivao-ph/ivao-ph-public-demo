import {
  durationText,
  fullDate,
  inPhilippines,
  phtTime,
  zuluTime,
} from '../data-management/atc-bookings/atc-bookings-format';

/** One session, as returned by GET /api/atc-lookup/sessions. */
export interface AtcSession {
  readonly id: number;
  readonly position: string;
  readonly frequency: number | null;
  readonly name: string | null;
  readonly vid: string;
  readonly rating: string;
  readonly division: string;
  readonly started_at: string;
  /** Null while the controller is still online. */
  readonly ended_at: string | null;
}

export interface AtcSessionsResponse {
  readonly sessions: readonly AtcSession[];
  readonly updated_at: string;
  /** The date filter that was applied; both null for the past 30 days. */
  readonly from_date: string | null;
  readonly to_date: string | null;
}

/** One session, or in the simplified view the sessions of one controller at one position on one day. */
export interface AtcSessionGroup extends AtcSession {
  readonly count: number;
  /** The time online, without the time between the sessions. */
  readonly milliseconds: number;
}

/** One row as shown in the table and written to the exported files. */
export interface AtcSessionRow {
  readonly id: number;
  readonly status: 'Online' | 'Ended';
  readonly position: string;
  readonly frequency: string;
  readonly controller: string;
  readonly vid: string;
  readonly rating: string;
  readonly division: string;
  readonly zulu: string;
  readonly pht: string;
  readonly sessions: string;
  readonly duration: string;
}

const NO_VALUE = '-';
const DAY_MS = 24 * 60 * 60 * 1000;

const lengthText = (milliseconds: number): string => durationText(milliseconds) || 'Under 1 min';

/** Every session by itself. One that is still open counts until the moment the list was read. */
export function toGroups(sessions: readonly AtcSession[], updatedAt: string): AtcSessionGroup[] {
  return sessions.map((session) => ({
    ...session,
    count: 1,
    milliseconds: Math.max(0, Date.parse(session.ended_at ?? updatedAt) - Date.parse(session.started_at)),
  }));
}

/**
 * Joins the sessions of the same VID at the same position on the same day in the Philippines, and adds up their time. A
 * session that runs over midnight counts on the day it started.
 */
export function simplify(groups: readonly AtcSessionGroup[]): AtcSessionGroup[] {
  const joined = new Map<string, AtcSessionGroup>();
  for (const group of groups) {
    const day = inPhilippines(Date.parse(group.started_at)).toISOString().slice(0, 10);
    const key = `${day}|${group.vid}|${group.position}`;
    const other = joined.get(key);
    if (!other) {
      joined.set(key, group);
      continue;
    }
    const [first, last] = [group, other].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
    joined.set(key, {
      ...last,
      started_at: first.started_at,
      ended_at: first.ended_at && last.ended_at && (first.ended_at > last.ended_at ? first.ended_at : last.ended_at),
      count: group.count + other.count,
      milliseconds: group.milliseconds + other.milliseconds,
    });
  }
  return [...joined.values()];
}

/** The search box: every word that was typed must be the position, the name, the VID, the rating or the division. */
export function matchesSearch(session: AtcSession, search: string): boolean {
  const text = [session.position, session.name, session.vid, session.rating, session.division].join(' ').toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** "29 Dec 2026, 23:32 - 01:30 (+1)": "(+1)" marks an end on the next day, and "now" a session that is still open. */
function spanText(start: Date, end: Date | null, time: (date: Date) => string): string {
  const days = end ? Math.floor(end.getTime() / DAY_MS) - Math.floor(start.getTime() / DAY_MS) : 0;
  return `${fullDate(start)}, ${time(start)} - ${end ? time(end) : 'now'}${days > 0 ? ` (+${days})` : ''}`;
}

export function toSessionRow(group: AtcSessionGroup, is12h: boolean): AtcSessionRow {
  const start = Date.parse(group.started_at);
  const end = group.ended_at === null ? null : Date.parse(group.ended_at);
  return {
    id: group.id,
    status: end === null ? 'Online' : 'Ended',
    position: group.position,
    frequency: group.frequency?.toFixed(3) ?? NO_VALUE,
    controller: group.name || NO_VALUE,
    vid: group.vid || NO_VALUE,
    rating: group.rating || NO_VALUE,
    division: group.division || NO_VALUE,
    zulu: spanText(new Date(start), end === null ? null : new Date(end), zuluTime),
    pht: spanText(inPhilippines(start), end === null ? null : inPhilippines(end), (date) => phtTime(date, is12h)),
    sessions: String(group.count),
    duration: lengthText(group.milliseconds),
  };
}

/** "59 sessions, 72 h 44 min in total, 5 controllers" */
export function totalText(groups: readonly AtcSessionGroup[]): string {
  const count = groups.reduce((sum, group) => sum + group.count, 0);
  const controllers = new Set(groups.map((group) => group.vid)).size;
  const time = count > 0 ? `, ${lengthText(groups.reduce((sum, group) => sum + group.milliseconds, 0))} in total` : '';
  return `${count} ${count === 1 ? 'session' : 'sessions'}${time}, ${controllers} ${controllers === 1 ? 'controller' : 'controllers'}`;
}

/** What the list covers: "Past 30 days", "1 Dec 2026 to 5 Dec 2026", "From 1 Dec 2026" or "Until 5 Dec 2026". */
export function periodText(fromDate: string | null, toDate: string | null): string {
  const day = (date: string) => fullDate(new Date(`${date}T00:00:00Z`));
  if (fromDate && toDate) {
    return fromDate === toDate ? day(fromDate) : `${day(fromDate)} to ${day(toDate)}`;
  }
  if (fromDate) {
    return `From ${day(fromDate)}`;
  }
  return toDate ? `Until ${day(toDate)}` : 'Past 30 days';
}

/** The headings of the table and of the exported files; only the simplified view has the number of sessions. */
export function sessionHeaders(isSimplified: boolean): string[] {
  return [
    'Status',
    'Position',
    'Frequency',
    'Controller',
    'VID',
    'Rating',
    'Division',
    'Date and Time (Zulu)',
    'Date and Time (PHT)',
    ...(isSimplified ? ['Sessions'] : []),
    'Duration',
  ];
}

/** The table as rows of text, headings first. */
export function toSessionExportRows(rows: readonly AtcSessionRow[], isSimplified: boolean): string[][] {
  return [
    sessionHeaders(isSimplified),
    ...rows.map((row) => [
      row.status,
      row.position,
      row.frequency,
      row.controller,
      row.vid,
      row.rating,
      row.division,
      row.zulu,
      row.pht,
      ...(isSimplified ? [row.sessions] : []),
      row.duration,
    ]),
  ];
}
