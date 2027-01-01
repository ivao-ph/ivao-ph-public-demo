import { describe, expect, it } from 'vitest';

import { AtcLookupResult } from '../../shared/atc-lookup-format';
import {
  AtcSession,
  SessionColumn,
  matchesSearch,
  periodText,
  simplify,
  sortSessionRows,
  toGroups,
  toRowsWithoutSession,
  toSessionExportRows,
  toSessionRow,
  totalText,
} from './atc-sessions-format';

const UPDATED = '2026-12-30T07:00:00.000Z';

function session(id: number, startedAt: string, endedAt: string | null, values: Partial<AtcSession> = {}): AtcSession {
  return {
    id,
    position: 'RPLL_TWR',
    frequency: 118.1,
    name: 'Ana Lim',
    vid: '100561',
    rating: 'AS3',
    division: 'XE',
    started_at: startedAt,
    ended_at: endedAt,
    ...values,
  };
}

const rowsOf = (sessions: AtcSession[], is12h = false) =>
  toGroups(sessions, UPDATED).map((group) => toSessionRow(group, is12h));

describe('ATC sessions table', () => {
  it('shows a session in Zulu and in Philippine Time, on a 24-hour and a 12-hour clock', () => {
    const ended = [session(1, '2026-12-29T15:32:00.000Z', '2026-12-29T17:30:00.000Z')];
    expect(rowsOf(ended)[0]).toMatchObject({
      status: 'Ended',
      frequency: '118.100',
      zulu: '29 Dec 2026, 1532Z - 1730Z',
      pht: '29 Dec 2026, 23:32 - 01:30 (+1)',
      duration: '1 h 58 min',
    });
    expect(rowsOf(ended, true)[0]).toMatchObject({
      zulu: '29 Dec 2026, 1532Z - 1730Z',
      pht: '29 Dec 2026, 11:32 PM - 1:30 AM (+1)',
    });
  });

  it('counts an open session until the list was read, and shows a very short one', () => {
    const [open, short] = rowsOf([
      session(1, '2026-12-30T05:45:00.000Z', null, { name: null, frequency: null }),
      session(2, '2026-12-30T05:00:00.000Z', '2026-12-30T05:00:09.000Z'),
    ]);
    expect(open).toMatchObject({
      status: 'Online',
      controller: '-',
      frequency: '-',
      pht: '30 Dec 2026, 13:45 - now',
      duration: '1 h 15 min',
    });
    expect(short.duration).toBe('Under 1 min');
  });

  it('joins the same VID at the same position on the same Philippine day', () => {
    const groups = toGroups(
      [
        // 00:30 on 30 December in the Philippines, although it is still the 29th in Zulu time.
        session(5, '2026-12-29T16:30:00.000Z', '2026-12-29T17:00:00.000Z'),
        session(4, '2026-12-29T10:00:00.000Z', '2026-12-29T11:30:00.000Z'),
        session(3, '2026-12-29T09:00:00.000Z', '2026-12-29T09:20:00.000Z', { position: 'RPLL_GND' }),
        session(2, '2026-12-29T08:30:00.000Z', '2026-12-29T09:00:00.000Z', { vid: '100562' }),
        session(1, '2026-12-29T08:00:00.000Z', '2026-12-29T08:45:00.000Z'),
      ],
      UPDATED,
    );
    const simplified = simplify(groups);
    expect(simplified.map(({ id, count }) => [id, count])).toEqual([
      [5, 1],
      [4, 2],
      [3, 1],
      [2, 1],
    ]);
    expect(toSessionRow(simplified[1], false)).toMatchObject({
      pht: '29 Dec 2026, 16:00 - 19:30',
      sessions: '2',
      duration: '2 h 15 min',
    });
    // The total is the same in both views.
    expect(totalText(simplified)).toBe('5 sessions, 3 h 35 min in total, 2 controllers');
    expect(totalText(groups)).toBe(totalText(simplified));
  });

  it('is online when one of the joined sessions is, and ends with the last one to end', () => {
    const [online] = simplify(
      toGroups(
        [
          session(2, '2026-12-30T06:00:00.000Z', null),
          session(1, '2026-12-30T05:00:00.000Z', '2026-12-30T05:30:00.000Z'),
        ],
        UPDATED,
      ),
    );
    expect(online).toMatchObject({ ended_at: null, started_at: '2026-12-30T05:00:00.000Z', milliseconds: 90 * 60_000 });

    const [overlap] = simplify(
      toGroups(
        [
          session(2, '2026-12-29T06:00:00.000Z', '2026-12-29T06:10:00.000Z'),
          session(1, '2026-12-29T05:00:00.000Z', '2026-12-29T07:00:00.000Z'),
        ],
        UPDATED,
      ),
    );
    expect(overlap.ended_at).toBe('2026-12-29T07:00:00.000Z');
  });

  it('searches by position, name and VID', () => {
    const ana = session(1, UPDATED, null);
    expect(matchesSearch(ana, 'twr ana')).toBe(true);
    expect(matchesSearch(ana, '100561')).toBe(true);
    expect(matchesSearch(ana, 'gnd')).toBe(false);
    expect(matchesSearch(session(2, UPDATED, null, { name: null }), 'null')).toBe(false);
  });

  it('sorts by the values behind the texts, with the rows without a value last', () => {
    const rows = [
      ...rowsOf([
        session(3, '2026-12-30T01:00:00.000Z', '2026-12-30T01:45:00.000Z', { rating: 'ADC', vid: '99' }),
        session(2, '2026-12-09T01:00:00.000Z', '2026-12-09T11:00:00.000Z', { rating: 'AS3', frequency: null }),
        session(1, '2026-11-30T01:00:00.000Z', '2026-11-30T03:00:00.000Z', { rating: 'SEC', frequency: 99.5 }),
      ]),
      ...toRowsWithoutSession(
        [{ vid: '8', status: 'ok', name: null, nameSource: null, ivaoMemberSince: null, listedSince: null }],
        [],
        '',
      ),
    ];
    const ids = (column: SessionColumn, direction: 'asc' | 'desc' = 'asc') =>
      sortSessionRows(rows, { column, direction }).map(({ id }) => id);
    expect(sortSessionRows(rows, null)).toEqual(rows);
    expect(ids('Date and Time (PHT)')).toEqual([1, 2, 3, -1]);
    expect(ids('Date and Time (Zulu)', 'desc')).toEqual([3, 2, 1, -1]);
    expect(ids('Duration')).toEqual([3, 1, 2, -1]);
    expect(ids('Rating')).toEqual([2, 3, 1, -1]);
    expect(ids('VID')).toEqual([-1, 3, 2, 1]);
    expect(ids('Frequency')).toEqual([1, 3, 2, -1]);
  });

  it('names the period and exports what the table shows', () => {
    expect(periodText(null, null)).toBe('Past 30 days');
    expect(periodText('2026-12-01', '2026-12-05')).toBe('1 Dec 2026 to 5 Dec 2026');
    expect(periodText('2026-12-01', '2026-12-01')).toBe('1 Dec 2026');
    expect(periodText('2026-12-01', null)).toBe('From 1 Dec 2026');
    expect(periodText(null, '2026-12-05')).toBe('Until 5 Dec 2026');

    const rows = rowsOf([session(1, '2026-12-29T05:00:00.000Z', '2026-12-29T07:00:00.000Z')]);
    for (const isSimplified of [true, false]) {
      const [headers, values] = toSessionExportRows(rows, isSimplified);
      expect(values).toHaveLength(headers.length);
      expect(values.at(-1)).toBe('2 h');
    }
  });

  it('shows who was looked up, also without a session', () => {
    const member = (vid: string, values: Partial<AtcLookupResult> = {}): AtcLookupResult => ({
      vid,
      status: 'ok',
      name: 'SkyRider',
      nameSource: 'nickname',
      ivaoMemberSince: '2021-03-14T00:00:00.000Z',
      listedSince: null,
      ...values,
    });
    const sessions = [session(1, '2026-12-29T05:00:00.000Z', '2026-12-29T07:00:00.000Z', { name: null })];
    const members = [member('100561'), member('7', { status: 'not-found', name: null }), member('8')];

    const row = toSessionRow(toGroups(sessions, UPDATED)[0], false, members[0]);
    expect(row).toMatchObject({ controller: 'SkyRider (nickname)', memberSince: '14 Mar 2021', listedSince: '-' });

    const without = toRowsWithoutSession(members, sessions, '');
    expect(without.map(({ vid, status, zulu }) => [vid, status, zulu])).toEqual([
      ['7', 'None', 'No IVAO account'],
      ['8', 'None', 'No ATC session'],
    ]);
    expect(new Set([row, ...without].map(({ id }) => id)).size).toBe(3);
    expect(toRowsWithoutSession(members, sessions, 'skyrider')).toHaveLength(1);
    expect(periodText(null, null, true)).toBe('Past 12 months');
    const [headers, values] = toSessionExportRows([row], true, true);
    expect(values).toHaveLength(headers.length);
    expect(values.slice(-2)).toEqual(['14 Mar 2021', '-']);
  });
});
