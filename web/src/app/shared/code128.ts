/**
 * Code 128 (code set B) barcodes, drawn as an SVG path: every printable ASCII character, so any web address fits.
 * Each symbol is written as its bar and space widths in modules, starting with a bar; the index is the symbol's value.
 */
const SYMBOLS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 ' +
  '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 ' +
  '232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 ' +
  '313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 ' +
  '111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 ' +
  '114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'
).split(' ');

const START_B = 104;
const STOP = 106;
/** The blank margin a scanner needs on each side, in modules. */
const QUIET_ZONE = 10;

export interface Barcode {
  /** `viewBox` of the SVG: one unit per module wide, one unit high (stretch it to any height). */
  viewBox: string;
  /** The black bars, as the SVG path. */
  path: string;
}

/** The barcode of `text`; characters outside printable ASCII cannot be written in code set B and are left out. */
export function code128(text: string): Barcode {
  const values = [...text].map((char) => char.charCodeAt(0) - 32).filter((value) => value >= 0 && value < 95);
  const checksum = values.reduce((sum, value, index) => sum + value * (index + 1), START_B) % 103;

  let position = QUIET_ZONE;
  let path = '';
  for (const symbol of [START_B, ...values, checksum, STOP]) {
    [...SYMBOLS[symbol]].forEach((digit, index) => {
      const width = Number(digit);
      if (index % 2 === 0) {
        path += `M${position} 0h${width}v1h-${width}z`;
      }
      position += width;
    });
  }

  return { viewBox: `0 0 ${position + QUIET_ZONE} 1`, path };
}
