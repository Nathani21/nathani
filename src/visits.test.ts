import { describe, expect, it } from 'vitest';
import { cameFrom, isSkipped, PROJECT, TOGGLE, visitUrl } from './visits';

const LIVE = 'nathani-nathani.vercel.app';

/** A stand-in for localStorage */
function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe('visitUrl', () => {
  it('counts a visit to the live site under its project name', () => {
    const url = new URL(visitUrl(LIVE, '', false, () => 0.5) ?? '');
    expect(url.origin + url.pathname).toBe('https://nathani.goatcounter.com/count');
    expect(url.searchParams.get('p')).toBe(PROJECT);
    expect(url.searchParams.get('r')).toBe(null);
  });

  it('ignores local runs, preview deployments and browsers that opted out', () => {
    expect(visitUrl('localhost:5173', '', false)).toBe(null);
    expect(visitUrl('nathani-git-main-noob-labs.vercel.app', '', false)).toBe(null);
    expect(visitUrl(LIVE, '', true)).toBe(null);
  });

  it('sends nothing except the project, the site they came from and a random number', () => {
    const url = new URL(visitUrl(LIVE, 'https://github.com/Nathani21/nathani?tab=readme', false) ?? '');
    expect([...url.searchParams.keys()]).toEqual(['p', 'r', 'rnd']);
    expect(url.searchParams.get('r')).toBe('https://github.com');
  });
});

describe('cameFrom', () => {
  it('keeps only the site, never the page or its query', () => {
    expect(cameFrom('https://example.com/inbox/42?token=secret#x', LIVE)).toBe('https://example.com');
  });

  it('is empty for no referrer, our own pages and anything that is not a web address', () => {
    expect(cameFrom('', LIVE)).toBe('');
    expect(cameFrom(`https://${LIVE}/`, LIVE)).toBe('');
    expect(cameFrom('android-app://com.example/', LIVE)).toBe('');
  });
});

describe('isSkipped', () => {
  it('is off until the toggle address is opened, and off again the second time', () => {
    const store = fakeStorage();
    expect(isSkipped('', () => store)).toBe(false);
    expect(isSkipped(TOGGLE, () => store)).toBe(true);
    expect(isSkipped('#work', () => store)).toBe(true);
    expect(isSkipped(TOGGLE, () => store)).toBe(false);
  });

  it('still respects the toggle for this page load when the browser blocks storage', () => {
    const blocked = () => {
      throw new Error('denied');
    };
    expect(isSkipped(TOGGLE, blocked)).toBe(true);
    expect(isSkipped('', blocked)).toBe(false);
  });
});
