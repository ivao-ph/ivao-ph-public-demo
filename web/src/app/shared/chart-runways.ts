/** Text such as "RWY 06", "RWY 06/24", "Runway 04L/R" or "RWYS 04R AND 04L" in a chart name. */
const RUNWAY_TEXT = /\b(?:RWYS?|RUNWAYS?)\s*((?:(?:\d{2}[LRC]?|[LRC])(?![A-Z0-9])(?:\s*(?:[/,&-]|AND)\s*)?)+)/gi;

/** The runways a chart name mentions, in the order written ("ILS RWY 04L/R" gives 04L and 04R). */
export function chartRunways(chartName: string): string[] {
  const runways = new Set<string>();
  for (const [, text] of chartName.matchAll(RUNWAY_TEXT)) {
    let number = '';
    for (const [, digits, side] of text.toUpperCase().matchAll(/(\d{2})?([LRC])?(?![A-Z0-9])/g)) {
      number = digits ?? number;
      if ((digits || side) && Number(number) >= 1 && Number(number) <= 36) {
        runways.add(`${number}${side ?? ''}`);
      }
    }
  }
  return [...runways];
}

/** Whether a chart is of use for a runway: one that names no runway always is, and "04" stands for 04L and 04R. */
export function chartFitsRunway(chartName: string, runway: string): boolean {
  const runways = chartRunways(chartName);
  return runways.length === 0 || runways.some((named) => named.startsWith(runway) || runway.startsWith(named));
}
