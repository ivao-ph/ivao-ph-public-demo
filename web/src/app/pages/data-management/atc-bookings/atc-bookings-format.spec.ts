import { describe, expect, it } from 'vitest';

import {
  AtcBooking,
  failedDaysText,
  matchesSearch,
  nextPosts,
  timeLabel,
  toBookingRow,
  zuluOf,
} from './atc-bookings-format';

const NOW = Date.parse('2026-12-30T12:05:00Z');
const BOOKING: AtcBooking = {
  id: 1,
  position: 'RPVM_TWR',
  frequency_name: 'Mactan Tower',
  frequency: 118.1,
  name: 'Ana Lim',
  vid: '100561',
  rating: 'AS3',
  division: 'XE',
  start_at: '2027-01-01T23:00:00.000Z',
  end_at: '2027-01-02T01:30:00.000Z',
  type: null,
  voice: false,
  booked_at: '2026-12-30T02:11:00.000Z',
};

describe('ATC bookings table', () => {
  it('shows the Philippine date, and the Zulu date when it is another day', () => {
    expect(toBookingRow(BOOKING, NOW)).toMatchObject({
      status: 'Upcoming',
      frequency: '118.100',
      date: 'Sat, 2 Jan 2027',
      zulu: '1 Jan 2300Z-0130Z',
      pht: '07:00-09:30',
      duration: '2 h 30 min',
      voice: 'No',
      bookedAt: '30 Dec 2026, 10:11',
    });
  });

  it('shows Philippine times on a 12-hour clock when asked, and Zulu time never', () => {
    const row = toBookingRow({ ...BOOKING, end_at: '2027-01-02T04:30:00.000Z' }, NOW, true);
    expect([row.pht, row.zulu]).toEqual(['7:00 AM - 12:30 PM', '1 Jan 2300Z-0430Z']);
    expect(row.bookedAt).toBe('30 Dec 2026, 10:11 AM');
    expect(['00:05', '12:00', '20:00'].map((time) => timeLabel(time, true))).toEqual([
      '12:05 AM',
      '12:00 PM',
      '8:00 PM',
    ]);
    expect(timeLabel('08:00', false)).toBe('08:00');
    expect(nextPosts(['21:30'], NOW, 1, true)).toEqual(['Wed, 30 Dec, 9:30 PM PHT (1330Z)']);
  });

  it('tells apart what runs now and what has ended', () => {
    expect(toBookingRow(BOOKING, Date.parse(BOOKING.start_at)).status).toBe('Now');
    expect(toBookingRow(BOOKING, Date.parse(BOOKING.end_at)).status).toBe('Ended');
  });

  it('shows a dash for what IVAO does not give', () => {
    const row = toBookingRow({ ...BOOKING, name: null, frequency: null, booked_at: null }, NOW);
    expect([row.controller, row.frequency, row.bookedAt]).toEqual(['-', '-', '-']);
  });

  it('finds a booking by every word that was typed', () => {
    const row = toBookingRow(BOOKING, NOW);
    expect(matchesSearch(row, ' ')).toBe(true);
    expect(matchesSearch(row, 'lim rpvm')).toBe(true);
    expect(matchesSearch(row, '100561')).toBe(true);
    expect(matchesSearch(row, 'lim rpll')).toBe(false);
  });

  it('names the days without an answer', () => {
    expect(failedDaysText([])).toBe('');
    expect(failedDaysText(['2027-01-03'])).toContain('for 3 Jan 2027, so bookings of that day');
    expect(failedDaysText(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'])).toContain(
      '3 Jan 2027, 4 Jan 2027, 5 Jan 2027 and 1 more day, so bookings of those days',
    );
  });
});

describe('automatic sending times', () => {
  it('gives the Zulu time of a Philippine time', () => {
    expect([zuluOf('20:00'), zuluOf('08:00'), zuluOf('06:30')]).toEqual(['1200Z', '0000Z', '2230Z']);
  });

  it('lists the next posts; a time already passed today starts tomorrow', () => {
    expect(nextPosts(['18:00', '08:00', '21:30'], NOW, 3)).toEqual([
      'Wed, 30 Dec, 21:30 PHT (1330Z)',
      'Thu, 31 Dec, 08:00 PHT (0000Z)',
      'Thu, 31 Dec, 18:00 PHT (1000Z)',
    ]);
    expect(nextPosts(['08:00'], NOW, 3)).toHaveLength(3);
    expect(nextPosts([], NOW, 3)).toEqual([]);
  });
});
