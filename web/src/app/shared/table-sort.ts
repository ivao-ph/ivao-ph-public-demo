export type SortDirection = 'asc' | 'desc';

/** The column a table is sorted by; null keeps the default order. */
export interface SortState<K extends string> {
  readonly column: K;
  readonly direction: SortDirection;
}

/** Text or number to sort by; null (or an empty text) means "no value" and always lands at the bottom. */
export type SortValue = string | number | null;

/** Sorts a copy of the rows by one column; rows without a value stay at the bottom in both directions. */
export function sortRows<T>(rows: readonly T[], valueOf: (row: T) => SortValue, direction: SortDirection): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = valueOf(a);
    const right = valueOf(b);
    const leftEmpty = left === null || left === '';
    const rightEmpty = right === null || right === '';
    if (leftEmpty || rightEmpty) {
      return leftEmpty === rightEmpty ? 0 : leftEmpty ? 1 : -1;
    }
    if (typeof left === 'number' && typeof right === 'number') {
      return sign * (left - right);
    }
    return sign * String(left).localeCompare(String(right), 'en', { numeric: true, sensitivity: 'base' });
  });
}

/** Click order of a header: ascending, then descending, then back to the default order. */
export function nextSort<K extends string>(current: SortState<K> | null, column: K): SortState<K> | null {
  if (current?.column !== column) {
    return { column, direction: 'asc' };
  }
  return current.direction === 'asc' ? { column, direction: 'desc' } : null;
}

/** "↑" or "↓" on the sorted column, nothing on the others. */
export function sortIndicator(sort: SortState<string> | null, column: string): string {
  return sort?.column === column ? (sort.direction === 'asc' ? '↑' : '↓') : '';
}

/** The aria-sort value of a column header. */
export function ariaSort(sort: SortState<string> | null, column: string): 'ascending' | 'descending' | 'none' {
  return sort?.column === column ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
}

/** Controller ratings from the lowest to the highest, so the Rating column sorts by rank and not alphabetically. */
const RATING_RANK: readonly string[] = ['OBS', 'AS1', 'AS2', 'AS3', 'ADC', 'APC', 'ACC', 'SEC', 'SAI', 'CAI', 'STAFF'];

/** The rank of a controller rating; null for an unknown one. */
export function ratingRank(rating: string): number | null {
  const rank = RATING_RANK.indexOf(rating);
  return rank === -1 ? null : rank;
}
