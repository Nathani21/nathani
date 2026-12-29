// Counts visits with GoatCounter: one image request per page load, with no cookies and no script
// of theirs. Pure: the page's address, referrer and storage are passed in.

const ENDPOINT = 'https://nathani.goatcounter.com/count';
/** The name this site is counted under; each project uses its own */
export const PROJECT = '/nathani';
/** Only the real site counts, not localhost or Vercel previews */
const LIVE_HOST = 'nathani-nathani.vercel.app';

/** Open the site once with this at the end of the address to stop counting that browser, or to start again */
export const TOGGLE = '#toggle-goatcounter';
const SKIP_KEY = 'skip-count';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Whether this browser asked not to be counted. Flips the setting when the address ends in TOGGLE. */
export function isSkipped(hash: string, storage: () => Store): boolean {
  try {
    const store = storage();
    if (hash === TOGGLE) {
      if (store.getItem(SKIP_KEY)) store.removeItem(SKIP_KEY);
      else store.setItem(SKIP_KEY, '1');
    }
    return store.getItem(SKIP_KEY) !== null;
  } catch {
    // Storage is blocked: the choice can't be remembered, but it still holds for this page load
    return hash === TOGGLE;
  }
}

/** The site a visitor came from, without the page or anything private in the address. '' when unknown. */
export function cameFrom(referrer: string, ownHost: string): string {
  try {
    const url = new URL(referrer);
    return /^https?:$/.test(url.protocol) && url.host !== ownHost ? url.origin : '';
  } catch {
    return '';
  }
}

/** The request that counts this visit, or null when it shouldn't be counted */
export function visitUrl(host: string, referrer: string, skipped: boolean, random: () => number = Math.random): string | null {
  if (host !== LIVE_HOST || skipped) return null;
  const query = new URLSearchParams({ p: PROJECT });
  const from = cameFrom(referrer, host);
  if (from) query.set('r', from);
  // Stops the browser from reusing the last answer
  query.set('rnd', random().toString(36).slice(2, 10));
  return `${ENDPOINT}?${query}`;
}
