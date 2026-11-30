import { describe, expect, it } from 'vitest';

import { decodeNotam, notamAbout, notamWords } from './notam-decoder';
import { CONDITIONS, ENGLISH, SHORT, SUBJECTS } from './notam-words';

// All the notices here are made up.
describe('NOTAM decoder', () => {
  it('spells out short forms', () => {
    expect(notamWords('TWY A CLSD DUE WIP.')).toBe('Taxiway A closed due to work in progress.');
    expect(notamWords('TWY A CLSD DUE TO WIP.')).toBe('Taxiway A closed due to work in progress.');
    expect(notamWords('RWY 06/24 CLSD FM 0100 TIL 0500 DLY.')).toBe('Runway 06/24 closed from 0100 until 0500 daily.');
    expect(notamWords('ILS RWY 06 GP U/S.')).toBe('ILS runway 06 glide path unserviceable.');
    expect(notamWords('VOR/DME INOP. CTN ADZ. AD/ATS HR CHANGED O/R.')).toBe(
      'VOR/DME not working. Caution advised. Aerodrome/air traffic services hours changed on request.',
    );
  });

  it('reads FLW by what comes before it', () => {
    expect(notamWords('FLW MARSHALLER INSTRUCTIONS.')).toBe('Follow marshaller instructions.');
    expect(notamWords('HR CHANGED AS FLW: CLSD')).toBe('Hours changed as follows: closed');
    expect(notamWords('CHANGES IN THE FLW PAGES:')).toBe('Changes in the following pages:');
  });

  it('reads a trigger notice for the AIP whole', () => {
    const notam = decodeNotam(
      'TRIGGER NOTAM - PERM AIP AMDT NR 001/99 WEF 01 JAN 2099. A. REVISION TO CHART (REF ZZZZ AD 2-1).',
      'FATT',
    );
    expect(notam.about).toBe('Aerodrome: trigger NOTAM');
    expect(notam.text).toBe(
      'Trigger NOTAM - permanent AIP amendment number 001/99 with effect from 01 JAN 2099. ' +
        'A. Revision to chart (reference ZZZZ AD 2-1).',
    );
  });

  it('keeps the names of the parts of the AIP', () => {
    expect(notamWords('AD 2.24, ENR 4.1 AND GEN 3')).toBe('AD 2.24, ENR 4.1 and GEN 3');
    expect(notamWords('AD CLSD, ENR')).toBe('Aerodrome closed, en route');
  });

  it('keeps the names of runways, taxiways and stands as written', () => {
    expect(notamWords('TWY GP CLSD.')).toBe('Taxiway GP closed.');
    expect(notamWords('TWY A1 AND B2 CLSD SE OF RWY 06.')).toBe('Taxiway A1 and B2 closed south-east of runway 06.');
    expect(notamWords('TWY SE CLSD.')).toBe('Taxiway SE closed.');
    expect(notamWords('TWYS S, T AND NE CLSD.')).toBe('Taxiways S, T and NE closed.');
    expect(notamWords('TWY A BTN TWY B AND C CLSD.')).toBe('Taxiway A between taxiway B and C closed.');
    expect(notamWords('APN 2 STANDS 5 AND 6 CLSD.')).toBe('Apron 2 stands 5 and 6 closed.');
    expect(notamWords('RWY 06L/24R CL LGT U/S.')).toBe('Runway 06L/24R centre line lights unserviceable.');
    expect(notamWords('TWY CL LGT U/S.')).toBe('Taxiway centre line lights unserviceable.');
    // A full stop ends the naming: what follows is a short form again.
    expect(notamWords('TWY A. GP U/S')).toBe('Taxiway A. Glide path unserviceable');
  });

  it('gives heights and lengths their units', () => {
    expect(notamWords('OBST ERECTED 150FT AGL, WI 5NM.')).toBe(
      'Obstacle erected 150 feet above ground level, within 5 nautical miles.',
    );
    expect(notamWords('SFC-FL100')).toBe('Surface to flight level 100');
    expect(notamWords('SFC-500FT AMSL')).toBe('Surface to 500 feet above mean sea level');
    expect(notamWords('FIRST 300M OF RWY 06 CLSD.')).toBe('First 300 metres of runway 06 closed.');
  });

  it('leaves what it does not know as written', () => {
    expect(notamWords('ZULU AREA ACT, CTC MANILA TWR 118.1')).toBe('ZULU area active, contact MANILA tower 118.1');
    expect(notamWords('1431N12101E')).toBe('1431N12101E');
    expect(notamWords('')).toBe('');
    expect(notamWords('...')).toBe('...');
  });

  it('leaves ordinary writing alone', () => {
    expect(notamWords('Taxiway A closed at Sun City.')).toBe('Taxiway A closed at Sun City.');
    expect(notamWords('Use RWY 06 only.')).toBe('Use runway 06 only.');
  });

  it('reads typing in small letters as capitals', () => {
    expect(notamWords('twy a clsd')).toBe('Taxiway A closed');
  });

  it('says what a notice is about from its Q code', () => {
    expect(notamAbout('MXLC')).toBe('Taxiway: closed');
    expect(notamAbout('qmrlc')).toBe('Runway: closed');
    expect(notamAbout('QIGAS')).toBe('ILS glide path: unserviceable');
    // "See the text" and what is not known are left out.
    expect(notamAbout('QOBXX')).toBe('Obstacle');
    expect(notamAbout('QZZLC')).toBe('Closed');
    expect(notamAbout('QXXXX')).toBeNull();
    expect(notamAbout('')).toBeNull();
    expect(notamAbout('MX')).toBeNull();
  });

  it('decodes a listed notice with its code', () => {
    expect(decodeNotam('TWY A CLSD DUE WIP.', 'MXLC')).toEqual({
      about: 'Taxiway: closed',
      text: 'Taxiway A closed due to work in progress.',
      before: [],
      after: [],
    });
  });

  it('sets out a full ICAO notice item by item', () => {
    const notam = decodeNotam(
      [
        '(A0002/26 NOTAMR A0001/26',
        'Q) ZZZZ/QRDCA/IV/BO/W/000/100/1431N12101E005',
        'A) ZZZZ B) 2611210100 C) 2612010930 EST',
        'D) DLY 0100-0930',
        'E) DNG AREA ACT. A) NORTH PART B) SOUTH PART.',
        'F) SFC G) FL100)',
      ].join('\n'),
    );
    expect(notam.about).toBe('Danger area: activated');
    expect(notam.before).toEqual([
      { label: 'NOTAM', value: 'A0002/26, replaces A0001/26' },
      { label: 'Where', value: 'ZZZZ' },
      { label: 'From', value: '21 Nov 2026 01:00Z' },
      { label: 'Until', value: '01 Dec 2026 09:30Z (estimated)' },
      { label: 'Times', value: 'Daily 0100-0930' },
    ]);
    expect(notam.text).toBe('Danger area active. A) north part B) south part.');
    expect(notam.after).toEqual([
      { label: 'Lower limit', value: 'Surface' },
      { label: 'Upper limit', value: 'Flight level 100' },
    ]);
  });

  it('needs no Q line or limits for a short ICAO notice', () => {
    const notam = decodeNotam('a) zzzz b) 2611210100 c) perm e) twy b clsd');
    expect(notam.about).toBeNull();
    expect(notam.before).toEqual([
      { label: 'Where', value: 'ZZZZ' },
      { label: 'From', value: '21 Nov 2026 01:00Z' },
      { label: 'Until', value: 'Permanent' },
    ]);
    expect(notam.text).toBe('Taxiway B closed');
  });

  it('does not take a lettered list for the ICAO form', () => {
    const notam = decodeNotam('A) RWY 06 CLSD E) TWY A CLSD');
    expect(notam.before).toEqual([]);
    expect(notam.text).toBe('A) runway 06 closed E) taxiway A closed');
  });

  it('writes the times of the US short form as dates', () => {
    expect(notamWords('!ZZZ 11/123 ZZZ RWY 04L/22R CLSD 2611210000-2612012400EST')).toBe(
      '!ZZZ 11/123 ZZZ runway 04L/22R closed from 21 Nov 2026 00:00Z to 01 Dec 2026 24:00Z (estimated)',
    );
    expect(notamWords('OBST 2611210000-PERM')).toBe('Obstacle from 21 Nov 2026 00:00Z to permanent');
  });

  it('leaves digits that are no date as written', () => {
    expect(notamWords('2613400000-2612010000')).toBe('2613400000-2612010000');
    expect(notamWords('2602300000-2612010000')).toBe('2602300000-2612010000');
    expect(notamWords('2611212500-2612010000')).toBe('2611212500-2612010000');
    const notam = decodeNotam('A) ZZZZ B) 9999999999 C) UFN E) TEST');
    expect(notam.before[1]).toEqual({ label: 'From', value: '9999999999' });
    expect(notam.before[2]).toEqual({ label: 'Until', value: 'Until further notice' });
  });

  it('does not fail on odd input', () => {
    for (const text of ['E)', 'A) ZZZZ E)', 'Q) E) F) G)', '(', ')', '()', '///', '- - -', 'F) G) E) A)']) {
      expect(() => decodeNotam(text)).not.toThrow();
    }
  });

  it('has well formed word lists', () => {
    expect([...SHORT].every(([short, long]) => short.length > 1 && short === short.toUpperCase() && long)).toBe(true);
    expect([...ENGLISH].every((word) => word.length > 1)).toBe(true);
    expect([...SUBJECTS.keys(), ...CONDITIONS.keys()].every((letters) => letters.length === 2)).toBe(true);
    expect(CONDITIONS.has('XX')).toBe(false);
  });
});
