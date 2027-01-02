import { describe as group, expect, it } from 'vitest';
import { REPO_DATA } from './data/repos';
import { BLURBS, PERSON, describe, orderRepos, parseRepoData, projectStatus } from './resume';
import type { Repo } from './resume';

const repo = (over: Partial<Repo> = {}): Repo => ({
  name: 'demo',
  url: 'https://github.com/Nathani21/demo',
  description: 'A demo.',
  homepage: null,
  language: 'TypeScript',
  release: null,
  ...over,
});

group('parseRepoData', () => {
  it('accepts the committed data', () => {
    const r = parseRepoData(REPO_DATA);
    expect(r.ok).toBe(true);
  });

  it('accepts a release with or without a date', () => {
    const r = parseRepoData({
      updated: '2026-12-16',
      repos: [repo({ release: { tag: 'v1.0', date: '2026-12-16' } }), repo({ name: 'b', release: { tag: 'v2', date: null } })],
    });
    expect(r.ok && r.value.repos.map((x) => x.release?.tag)).toEqual(['v1.0', 'v2']);
  });

  it('accepts real boundary dates', () => {
    expect(parseRepoData({ updated: '2026-02-28', repos: [] }).ok).toBe(true);
    expect(parseRepoData({ updated: '2028-02-29', repos: [] }).ok).toBe(true);
  });

  it.each([
    { label: 'not an object', raw: [] },
    { label: 'bad date', raw: { updated: 'yesterday', repos: [] } },
    { label: 'impossible date', raw: { updated: '2026-02-30', repos: [] } },
    { label: 'impossible release date', raw: { updated: '2026-12-16', repos: [{ ...repo(), release: { tag: 'v1', date: '2026-13-01' } }] } },
    { label: 'repos not a list', raw: { updated: '2026-12-16', repos: {} } },
    { label: 'bad name', raw: { updated: '2026-12-16', repos: [{ ...repo(), name: '<b>' }] } },
    { label: 'non-GitHub url', raw: { updated: '2026-12-16', repos: [{ ...repo(), url: 'https://evil.example' }] } },
    { label: 'numeric description', raw: { updated: '2026-12-16', repos: [{ ...repo(), description: 5 }] } },
    { label: 'bad release', raw: { updated: '2026-12-16', repos: [{ ...repo(), release: { tag: 1 } }] } },
  ])('rejects $label', ({ raw }) => {
    const r = parseRepoData(raw);
    expect(r.ok).toBe(false);
  });
});

group('projectStatus', () => {
  it('is live when there is a website, even with a release', () => {
    expect(projectStatus(repo({ homepage: 'https://x.vercel.app', release: { tag: 'v1', date: null } }))).toBe('live');
  });

  it('is released with a release and no website', () => {
    expect(projectStatus(repo({ release: { tag: 'v1', date: null } }))).toBe('released');
  });

  it('is in progress with neither', () => {
    expect(projectStatus(repo())).toBe('in progress');
  });
});

group('orderRepos', () => {
  it('puts the preferred order first, then the rest A to Z', () => {
    const list = ['zeta', 'keysmith', 'alpha', 'portfolens'].map((name) => repo({ name }));
    expect(orderRepos(list, ['portfolens', 'keysmith']).map((r) => r.name)).toEqual(['portfolens', 'keysmith', 'alpha', 'zeta']);
  });

  it('does not change the input', () => {
    const list = [repo({ name: 'b' }), repo({ name: 'a' })];
    orderRepos(list, []);
    expect(list.map((r) => r.name)).toEqual(['b', 'a']);
  });
});

group('describe', () => {
  it('prefers the hand-written line', () => {
    expect(describe(repo({ name: 'x', description: 'GitHub text' }), { x: 'Mine' })).toBe('Mine');
  });

  it('falls back to the GitHub description, then a neutral line', () => {
    expect(describe(repo({ description: 'GitHub text' }), {})).toBe('GitHub text');
    expect(describe(repo({ description: '  ' }), {})).toBe('Details on GitHub.');
  });

  it('ignores inherited keys such as "constructor"', () => {
    expect(describe(repo({ name: 'constructor', description: 'Real' }), {})).toBe('Real');
  });
});

group('content rules', () => {
  const data = parseRepoData(REPO_DATA);
  const names = data.ok ? data.value.repos.map((r) => r.name) : [];
  const text = JSON.stringify({ PERSON, BLURBS, names });

  it('has no phone number', () => {
    expect(text).not.toMatch(/\+?\d[\d\s-]{8,}\d/);
  });

  it('never names a deleted project', () => {
    for (const gone of ['ghostink', 'callsign', 'headway', 'fintech-radar', 'zoneboard', 'spendwise', 'watch-radar', 'floor-control', 'slipstream']) {
      expect(text.toLowerCase()).not.toContain(gone);
    }
  });

  it("doesn't claim glyphchat uses the Signal Protocol (it was dropped for Web Crypto)", () => {
    expect(BLURBS.glyphchat).not.toMatch(/signal/i);
  });
});
