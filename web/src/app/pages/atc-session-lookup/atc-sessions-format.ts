import { AtcLookupResult } from '../../shared/atc-lookup-format';
import { SortState, SortValue, ratingRank, sortRows } from '../../shared/table-sort';
import {
  durationText,
  fullDate,
  inPhilippines,
  phtTime,
  zuluTime,
} from '../data-management/atc-bookings/atc-bookings-format';

/** One session, as returned by GET /api/atc-lookup/sessions and POST /api/atc-lookup. */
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
  /** Only for a VID lookup: who was looked up. */
  readonly members?: readonly AtcLookupResult[];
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
  /** "None": a VID of the lookup without any session. */
  readonly status: 'Online' | 'Ended' | 'None';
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
  /** Shown for a VID lookup only. */
  readonly memberSince: string;
  readonly listedSince: string;
  /** What the dates and the duration are sorted by, as their texts do not sort; null without a value. */
  readonly startedAt: number | null;
  readonly milliseconds: number | null;
  readonly memberSinceAt: number | null;
  readonly listedSinceAt: number | null;
}

/** The headings of the table, which are also what it is sorted by. */
export type SessionColumn =
  | 'Status'
  | 'Position'
  | 'Frequency'
  | 'Controller'
  | 'VID'
  | 'Rating'
  | 'Division'
  | 'Date and Time (Zulu)'
  | 'Date and Time (PHT)'
  | 'Sessions'
  | 'Duration'
  | 'IVAO Member Since'
  | 'PH List Since';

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
  return matchesWords([session.position, session.name, session.vid, session.rating, session.division], search);
}

function matchesWords(values: readonly (string | null)[], search: string): boolean {
  const text = values.join(' ').toLowerCase();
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

const dayText = (moment: string | null | undefined): string => (moment ? fullDate(new Date(moment)) : NO_VALUE);

const dayValue = (moment: string | null | undefined): number | null => (moment ? Date.parse(moment) : null);

/** The name of somebody who was looked up; a nickname is marked as one. */
const memberName = (member: AtcLookupResult): string | null =>
  member.name && member.nameSource === 'nickname' ? `${member.name} (nickname)` : member.name;

/** The members of a VID lookup without any session, each as a row that says so. The search box applies to them too. */
export function toRowsWithoutSession(
  members: readonly AtcLookupResult[],
  sessions: readonly AtcSession[],
  search: string,
): AtcSessionRow[] {
  const found = new Set(sessions.map(({ vid }) => vid));
  const reasons = { ok: 'No ATC session', 'not-found': 'No IVAO account', failed: 'IVAO did not answer, search again' };
  return members
    .filter((member) => !found.has(member.vid) && matchesWords([member.name, member.vid], search))
    .map((member, index) => ({
      // Below zero, so never the id of a session.
      id: -1 - index,
      status: 'None',
      position: NO_VALUE,
      frequency: NO_VALUE,
      controller: memberName(member) || NO_VALUE,
      vid: member.vid,
      rating: NO_VALUE,
      division: NO_VALUE,
      zulu: reasons[member.status],
      pht: NO_VALUE,
      sessions: '0',
      duration: NO_VALUE,
      memberSince: dayText(member.ivaoMemberSince),
      listedSince: dayText(member.listedSince),
      startedAt: null,
      milliseconds: null,
      memberSinceAt: dayValue(member.ivaoMemberSince),
      listedSinceAt: dayValue(member.listedSince),
    }));
}

export function toSessionRow(group: AtcSessionGroup, is12h: boolean, member?: AtcLookupResult): AtcSessionRow {
  const start = Date.parse(group.started_at);
  const end = group.ended_at === null ? null : Date.parse(group.ended_at);
  return {
    id: group.id,
    status: end === null ? 'Online' : 'Ended',
    position: group.position,
    frequency: group.frequency?.toFixed(3) ?? NO_VALUE,
    controller: (member && memberName(member)) || group.name || NO_VALUE,
    vid: group.vid || NO_VALUE,
    rating: group.rating || NO_VALUE,
    division: group.division || NO_VALUE,
    zulu: spanText(new Date(start), end === null ? null : new Date(end), zuluTime),
    pht: spanText(inPhilippines(start), end === null ? null : inPhilippines(end), (date) => phtTime(date, is12h)),
    sessions: String(group.count),
    duration: lengthText(group.milliseconds),
    memberSince: dayText(member?.ivaoMemberSince),
    listedSince: dayText(member?.listedSince),
    startedAt: start,
    milliseconds: group.milliseconds,
    memberSinceAt: dayValue(member?.ivaoMemberSince),
    listedSinceAt: dayValue(member?.listedSince),
  };
}

function sortValue(row: AtcSessionRow, column: SessionColumn): SortValue {
  const text = (value: string) => (value === NO_VALUE ? null : value);
  switch (column) {
    case 'Status':
      return row.status === 'None' ? null : row.status;
    case 'Position':
      return text(row.position);
    case 'Frequency':
      return text(row.frequency);
    case 'Controller':
      return text(row.controller);
    case 'VID':
      return text(row.vid);
    case 'Rating':
      return ratingRank(row.rating);
    case 'Division':
      return text(row.division);
    case 'Date and Time (Zulu)':
    case 'Date and Time (PHT)':
      return row.startedAt;
    case 'Sessions':
      return Number(row.sessions);
    case 'Duration':
      return row.milliseconds;
    case 'IVAO Member Since':
      return row.memberSinceAt;
    case 'PH List Since':
      return row.listedSinceAt;
  }
}

/** The rows in the order picked with the headings; without one they stay as they are, the newest session first. */
export function sortSessionRows(
  rows: readonly AtcSessionRow[],
  sort: SortState<SessionColumn> | null,
): AtcSessionRow[] {
  return sort ? sortRows(rows, (row) => sortValue(row, sort.column), sort.direction) : [...rows];
}

/** "59 sessions, 72 h 44 min in total, 5 controllers" */
export function totalText(groups: readonly AtcSessionGroup[]): string {
  const count = groups.reduce((sum, group) => sum + group.count, 0);
  const controllers = new Set(groups.map((group) => group.vid)).size;
  const time = count > 0 ? `, ${lengthText(groups.reduce((sum, group) => sum + group.milliseconds, 0))} in total` : '';
  return `${count} ${count === 1 ? 'session' : 'sessions'}${time}, ${controllers} ${controllers === 1 ? 'controller' : 'controllers'}`;
}

/** What the list covers: "Past 30 days" ("Past 12 months" for a VID lookup), "1 Dec 2026 to 5 Dec 2026", "From 1 Dec 2026" or "Until 5 Dec 2026". */
export function periodText(fromDate: string | null, toDate: string | null, isLookup = false): string {
  const day = (date: string) => fullDate(new Date(`${date}T00:00:00Z`));
  if (fromDate && toDate) {
    return fromDate === toDate ? day(fromDate) : `${day(fromDate)} to ${day(toDate)}`;
  }
  if (fromDate) {
    return `From ${day(fromDate)}`;
  }
  return toDate ? `Until ${day(toDate)}` : isLookup ? 'Past 12 months' : 'Past 30 days';
}

/**
 * The headings of the table and of the exported files. Only the simplified view has the number of sessions, and only a VID
 * lookup the membership dates.
 */
export function sessionHeaders(isSimplified: boolean, isLookup = false): SessionColumn[] {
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
    ...(isSimplified ? (['Sessions'] as const) : []),
    'Duration',
    ...(isLookup ? (['IVAO Member Since', 'PH List Since'] as const) : []),
  ];
}

/** The table as rows of text, headings first. */
export function toSessionExportRows(
  rows: readonly AtcSessionRow[],
  isSimplified: boolean,
  isLookup = false,
): string[][] {
  return [
    sessionHeaders(isSimplified, isLookup),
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
      ...(isLookup ? [row.memberSince, row.listedSince] : []),
    ]),
  ];
}
