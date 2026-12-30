/** How many VIDs one search accepts. Keep in step with MAX_LOOKUP_VIDS of the backend. */
export const MAX_LOOKUP_VIDS = 50;

/** Who a VID is, as returned with the sessions by POST /api/atc-lookup. */
export interface AtcLookupResult {
  readonly vid: string;
  readonly status: 'ok' | 'not-found' | 'failed';
  readonly name: string | null;
  readonly nameSource: 'members' | 'ivao' | 'nickname' | null;
  readonly ivaoMemberSince: string | null;
  /** When the VID was added to the Members list of this site. */
  readonly listedSince: string | null;
}

/** Splits what was typed or pasted (commas, semicolons, spaces, tabs, new lines) into VIDs and everything else. */
export function parseVids(text: string): { vids: string[]; skipped: string[] } {
  const tokens = [...new Set(text.split(/[\s,;]+/).filter((token) => token !== ''))];
  return {
    vids: tokens.filter((token) => /^\d{1,10}$/.test(token)),
    skipped: tokens.filter((token) => !/^\d{1,10}$/.test(token)),
  };
}
