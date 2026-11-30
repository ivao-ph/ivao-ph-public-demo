import { CONDITIONS, ENGLISH, SHORT, SUBJECTS, UNITS } from './notam-words';

/**
 * Spells out a NOTAM's short forms. Sentences are not rewritten: a word not known stays as written, and so do the
 * names of runways, taxiways, aprons and stands. All of it is done here, in the browser, from the lists in
 * `notam-words.ts`.
 */

/** One further item of a full ICAO NOTAM, such as "Where" with "RPLL". */
export interface NotamItem {
  readonly label: string;
  readonly value: string;
}

/** A NOTAM in plain words. */
export interface PlainNotam {
  /** What it is about, from its Q code, e.g. "Taxiway: closed"; null where no code says. */
  readonly about: string | null;
  /** What the notice says. */
  readonly text: string;
  /** The items of a full ICAO NOTAM that come before its text; empty for any other. */
  readonly before: readonly NotamItem[];
  /** Those that come after it: the lower and upper limit. */
  readonly after: readonly NotamItem[];
}

/** Where an item such as "E)" stands in a full ICAO NOTAM. */
interface Mark {
  readonly letter: string;
  readonly start: number;
  readonly end: number;
}

/** Whether a name of a runway, taxiway and so on is expected next, or has just been given. */
type Naming = 'none' | 'due' | 'given';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LIMIT_LENGTH = 40;

const WORD = /[A-Za-z0-9]+(?:[./][A-Za-z0-9]+)*/g;
const MEASURE = /^(\d+(?:\.\d+)?)(FT|NM|KM|M|KT|MHZ|KHZ|HR|HRS|MIN|DEG|KG|LB|LBS)$/;
/** A measure of two digits or more, which is no name: 45M is a length, 2M may be a taxiway. */
const LONG_MEASURE = /^\d{2,}(FT|NM|KM|M|KT)$/;
const FLIGHT_LEVEL = /^FL(\d{2,3})$/;
/** The three parts of an AIP, and the numbers of their sections, as in "AD 2" and "ENR 4.1". */
const AIP_PARTS = new Set(['AD', 'ENR', 'GEN']);
const AIP_SECTION = /^[0-7](\.\d+)*$/;
const TIME_RANGE = /(?<![A-Za-z0-9])(\d{10})-(\d{10}|PERM)(EST)?(?![A-Za-z0-9])/g;
/** "SFC-FL100": from the ground to a height. */
const FROM_THE_GROUND = /\b(SFC|GND) ?- ?(?=FL ?\d|\d)/g;
const SENTENCE_START = /(^\s*|[.!?]\s+|\n[ \t]*\n\s*)([a-z])/g;
const ITEM = /(?<!\S)([QABCDEFG])\)/g;
const PLACES = /^[A-Z]{4}(\s+[A-Z]{4})*$/;
const Q_LINE = /^[A-Z]{4}\s*\/\s*(Q[A-Z]{4})/;
const HEADING = /^([A-Z]\d{4}\/\d{2})\s+NOTAM([NRC])(?:[ \t]+([A-Z]\d{4}\/\d{2}))?/;
const MOMENT = /^(\d{10})\s*(EST)?$/;

/** The words that a name follows. */
const NAMED = new Set(
  'TWY TWYS TAXIWAY TAXIWAYS TXL RWY RWYS RUNWAY RUNWAYS APN APRON STAND STANDS GATE GATES BAY BAYS'.split(' '),
);
/** The words that lead from one name to the next. */
const JOINING = new Set(['AND', 'OR', 'TO', 'BTN', 'BTWN', 'BETWEEN']);
/** Short words that are not taken for names. */
const NEVER_NAMES = new Set('AN AS AT BE BY CL FM H24 IF IN IS NO OF ON OR TO UP WI'.split(' '));

/** `notam` in plain words. `code` is its Q code where that came apart from the text. */
export function decodeNotam(notam: string, code = ''): PlainNotam {
  const written = capitals(notam.replace(/\r/g, '').trim());
  return fullNotam(written, code) ?? { about: notamAbout(code), text: notamWords(written), before: [], after: [] };
}

/** What the Q code `code` says, with or without its Q: "MXLC" is "Taxiway: closed". */
export function notamAbout(code: string): string | null {
  const trimmed = code.trim().toUpperCase();
  const letters = trimmed.length === 5 && trimmed.startsWith('Q') ? trimmed.slice(1) : trimmed;
  if (letters.length !== 4) {
    return null;
  }
  const about = [SUBJECTS.get(letters.slice(0, 2)), CONDITIONS.get(letters.slice(2))].filter(Boolean).join(': ');
  return about ? about.charAt(0).toUpperCase() + about.slice(1) : null;
}

/** `text` with its short forms spelled out and its times written as dates. */
export function notamWords(text: string): string {
  const prepared = capitals(text).replace(TIME_RANGE, range).replace(FROM_THE_GROUND, '$1 TO ');
  const found = [...prepared.matchAll(WORD)];
  let out = '';
  let done = 0;
  let naming = 'none' as Naming;
  let runway = false;
  for (let index = 0; index < found.length; index++) {
    const word = found[index][0];
    const gap = prepared.slice(done, found[index].index);
    out += gap;
    done = found[index].index + word.length;
    if (/[.;]/.test(gap)) {
      naming = 'none';
    } else if (naming === 'given' && /[,&/-]/.test(gap)) {
      naming = 'due';
    }
    const upper = word.toUpperCase();
    if (NAMED.has(upper)) {
      out += plain(word);
      naming = 'due';
      runway = upper.startsWith('R');
    } else if (naming === 'due' && isName(word, runway)) {
      out += word;
      naming = 'given';
    } else {
      out += inPlace(word, found[index - 1]?.[0], found[index + 1]?.[0]);
      naming = naming !== 'none' && JOINING.has(upper) ? 'due' : 'none';
    }
  }
  out += prepared.slice(done);
  return out.replace(SENTENCE_START, (_, start: string, letter: string) => start + letter.toUpperCase());
}

/** `word` as it reads between the words `before` and `after` it. */
function inPlace(word: string, before: string | undefined, after: string | undefined): string {
  // NOTAMs leave the "to" out of "due to".
  if (word === 'DUE' && after !== 'TO') {
    return 'due to';
  }
  if (word === 'FLW' && before === 'AS') {
    return 'follows';
  }
  if (word === 'FLW' && before === 'THE') {
    return 'following';
  }
  // "AD 2" is a part of the AIP, the country's book of aeronautical information.
  if (AIP_PARTS.has(word) && after !== undefined && AIP_SECTION.test(after)) {
    return word;
  }
  return plain(word);
}

/** What is typed all in small letters is read as if in capitals, as NOTAMs are. */
function capitals(text: string): string {
  return /\p{Lu}/u.test(text) ? text : text.toUpperCase();
}

/** One word spelled out, or as written where it is no short form. A word with small letters is left alone. */
function plain(word: string): string {
  if (/\p{Ll}/u.test(word)) {
    return word;
  }
  const long = SHORT.get(word);
  if (long !== undefined) {
    return long;
  }
  if (ENGLISH.has(word)) {
    return word.toLowerCase();
  }
  const measure = MEASURE.exec(word);
  if (measure) {
    return `${measure[1]} ${UNITS.get(measure[2])}`;
  }
  const level = FLIGHT_LEVEL.exec(word);
  if (level) {
    return `flight level ${level[1]}`;
  }
  return word.includes('/') ? word.split('/').map(plain).join('/') : word;
}

/** True where `word`, after a word such as TWY, is the name of one: "A", "B2", "GP"; after RWY only "06L". */
function isName(word: string, runway: boolean): boolean {
  return word
    .split('/')
    .every(
      (part) =>
        !NEVER_NAMES.has(part.toUpperCase()) &&
        !LONG_MEASURE.test(part) &&
        (/\d/.test(part) || (!runway && part.length <= 2)),
    );
}

/** A full ICAO NOTAM, item by item; null where `written` is not one. */
function fullNotam(written: string, code: string): PlainNotam | null {
  const message = written.startsWith('(') ? written.slice(1).replace(/\)$/, '').trim() : written;
  const marks: Mark[] = [...message.matchAll(ITEM)].map((match) => ({
    letter: match[1],
    start: match.index,
    end: match.index + match[0].length,
  }));
  const e = marks.find((mark) => mark.letter === 'E');
  if (!e) {
    return null;
  }

  // The items before the text, each looked for after the one before it.
  const used: Mark[] = [];
  let from = 0;
  for (const letter of 'QABCD') {
    const mark = marks.find((m) => m.letter === letter && m.start >= from && m.start < e.start);
    if (mark) {
      used.push(mark);
      from = mark.end;
    }
  }
  used.push(e);
  // The limits close the notice, and come as a pair. Anything longer is part of the text.
  const lower = marks.filter((m) => m.letter === 'F' && m.start >= e.end).pop();
  const upper = lower && marks.filter((m) => m.letter === 'G' && m.start >= lower.end).pop();
  if (lower && upper && upper.start - lower.end < LIMIT_LENGTH && message.length - upper.end < LIMIT_LENGTH) {
    used.push(lower, upper);
  }
  const items = new Map<string, string>(
    used.map((mark, index) => [mark.letter, message.slice(mark.end, used[index + 1]?.start).trim()]),
  );

  const place = items.get('A') ?? '';
  const qualifiers = items.get('Q') ?? '';
  // Lists in a text are lettered too, so a place or a Q line must show that this is the ICAO form.
  if (!PLACES.test(place) && !Q_LINE.test(qualifiers)) {
    return null;
  }

  const before: NotamItem[] = [];
  const add = (list: NotamItem[], letter: string, label: string, read: (value: string) => string) => {
    const value = items.get(letter);
    if (value !== undefined) {
      list.push({ label, value: read(value) });
    }
  };
  const heading = HEADING.exec(message);
  if (heading) {
    before.push({ label: 'NOTAM', value: headingWords(heading) });
  }
  if (place) {
    before.push({ label: 'Where', value: place });
  }
  add(before, 'B', 'From', moment);
  add(before, 'C', 'Until', moment);
  add(before, 'D', 'Times', notamWords);
  const after: NotamItem[] = [];
  add(after, 'F', 'Lower limit', notamWords);
  add(after, 'G', 'Upper limit', notamWords);

  const own = Q_LINE.exec(qualifiers)?.[1];
  return { about: notamAbout(own ?? code), text: notamWords(items.get('E') ?? ''), before, after };
}

/** "A0002/26, replaces A0001/26" */
function headingWords(match: RegExpExecArray): string {
  const [, number, kind, other = ''] = match;
  const does = kind === 'N' ? 'new' : kind === 'R' ? `replaces ${other}` : `cancels ${other}`;
  return `${number}, ${does.trim()}`;
}

/** A time of items B and C: ten digits, with EST where it is an estimate, or words such as PERM. */
function moment(value: string): string {
  const match = MOMENT.exec(value);
  if (!match) {
    return notamWords(value);
  }
  const written = date(match[1]);
  if (written === null) {
    return value;
  }
  return match[2] ? `${written} (estimated)` : written;
}

/** "2611210000-2612010000EST", as the US writes the time a notice is in force. */
function range(match: string, start: string, end: string, estimate: string | undefined): string {
  const from = date(start);
  const to = end === 'PERM' ? 'permanent' : date(end);
  if (from === null || to === null) {
    return match;
  }
  return `from ${from} to ${to}${estimate ? ' (estimated)' : ''}`;
}

/** "2611211040" as "21 Nov 2026 10:40Z"; null where the digits are no date and time. */
function date(digits: string): string | null {
  const [year, month, day, hour, minute] = digits.match(/\d\d/g) ?? [];
  // 24:00 is written for the end of a day.
  const inDay = (Number(hour) < 24 && Number(minute) < 60) || (hour === '24' && minute === '00');
  const at = new Date(Date.UTC(2000 + Number(year), Number(month) - 1, Number(day)));
  const real = at.getUTCMonth() === Number(month) - 1 && at.getUTCDate() === Number(day);
  if (!inDay || !real) {
    return null;
  }
  return `${day} ${MONTHS[Number(month) - 1]} 20${year} ${hour}:${minute}Z`;
}
