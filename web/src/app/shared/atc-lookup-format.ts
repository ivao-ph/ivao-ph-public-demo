/** How many VIDs one search accepts. Keep in step with MAX_LOOKUP_VIDS of the backend. */
export const MAX_LOOKUP_VIDS = 50;

/** One result, as returned by POST /api/atc-lookup. */
export interface AtcLookupResult {
  readonly vid: string;
  readonly status: 'ok' | 'not-found' | 'failed';
  readonly name: string | null;
  readonly nameSource: 'members' | 'ivao' | 'nickname' | null;
  readonly ivaoMemberSince: string | null;
  readonly listedSince: string | null;
  readonly lastAtcSession: {
    readonly callsign: string;
    readonly startedAt: string;
    readonly endedAt: string | null;
  } | null;
}

/** One row as shown in the table and written to the exported files. */
export interface AtcLookupTableRow {
  readonly vid: string;
  readonly name: string;
  /** "missing" is greyed, "error" is red, "nickname" gets a tag. */
  readonly nameKind: 'name' | 'nickname' | 'missing' | 'error';
  readonly memberSince: string;
  readonly listedSince: string;
  readonly session: string;
  /** The account was found but has no ATC session to show. */
  readonly noSession: boolean;
  readonly when: string;
}

export const ATC_LOOKUP_HEADERS = [
  'VID',
  'Name',
  'IVAO member since',
  'PH list since',
  'Last ATC session',
  'Date and time',
] as const;

const NO_VALUE = '-';

/** Splits what was typed or pasted (commas, semicolons, spaces, tabs, new lines) into VIDs and everything else. */
export function parseVids(text: string): { vids: string[]; skipped: string[] } {
  const tokens = [...new Set(text.split(/[\s,;]+/).filter((token) => token !== ''))];
  return {
    vids: tokens.filter((token) => /^\d{1,10}$/.test(token)),
    skipped: tokens.filter((token) => !/^\d{1,10}$/.test(token)),
  };
}

const two = (value: number): string => String(value).padStart(2, '0');

/** MM/dd/yyyy in UTC; "-" when there is no date. */
export function formatUtcDate(moment: string | null): string {
  const date = new Date(moment ?? '');
  return Number.isNaN(date.getTime())
    ? NO_VALUE
    : `${two(date.getUTCMonth() + 1)}/${two(date.getUTCDate())}/${date.getUTCFullYear()}`;
}

const zuluTime = (date: Date): string => `${two(date.getUTCHours())}${two(date.getUTCMinutes())}z`;
const utcDay = (date: Date): number => Math.floor(date.getTime() / 86_400_000);

/**
 * "MM/dd/yyyy HHmmz-HHmmz" in UTC, dated by the start of the session. "(+1)" marks an end on the next day, and
 * "online now" stands for the end of a session that is still open.
 */
export function formatSessionWhen(startedAt: string, endedAt: string | null): string {
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) {
    return NO_VALUE;
  }
  const from = `${formatUtcDate(startedAt)} ${zuluTime(start)}`;
  const end = new Date(endedAt ?? '');
  if (Number.isNaN(end.getTime())) {
    return `${from}-online now`;
  }
  const days = utcDay(end) - utcDay(start);
  return `${from}-${zuluTime(end)}${days > 0 ? ` (+${days})` : ''}`;
}

export function toTableRow(result: AtcLookupResult): AtcLookupTableRow {
  const session = result.lastAtcSession;
  const found = result.status === 'ok';
  let name = result.name ?? 'Name not shared';
  let nameKind: AtcLookupTableRow['nameKind'] = 'missing';
  if (!found) {
    name = result.status === 'not-found' ? 'No IVAO account' : 'Lookup failed';
    nameKind = 'error';
  } else if (result.name) {
    nameKind = result.nameSource === 'nickname' ? 'nickname' : 'name';
  }

  return {
    vid: result.vid,
    name,
    nameKind,
    memberSince: formatUtcDate(result.ivaoMemberSince),
    listedSince: formatUtcDate(result.listedSince),
    session: session?.callsign ?? (found ? 'None in the last 12 months' : NO_VALUE),
    noSession: found && !session,
    when: session ? formatSessionWhen(session.startedAt, session.endedAt) : NO_VALUE,
  };
}

/** The table as rows of text, headings first. */
export function toExportRows(rows: readonly AtcLookupTableRow[]): string[][] {
  return [
    [...ATC_LOOKUP_HEADERS],
    ...rows.map((row) => [
      row.vid,
      row.nameKind === 'nickname' ? `${row.name} (nickname)` : row.name,
      row.memberSince,
      row.listedSince,
      row.session,
      row.when,
    ]),
  ];
}
