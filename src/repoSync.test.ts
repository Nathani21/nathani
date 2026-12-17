import { describe, expect, it } from 'vitest';
import { parseRepoData } from './resume';
import type { Repo } from './resume';
import { buildRepoData, renderRepoFile, sameRepos, selectResumeRepos, toRepo } from './repoSync';
import type { ApiRepo } from './repoSync';

const api = (over: Partial<ApiRepo> = {}): ApiRepo => ({
  name: 'demo',
  html_url: 'https://github.com/Nathani21/demo',
  description: 'A demo.',
  homepage: null,
  language: 'TypeScript',
  topics: ['resume'],
  archived: false,
  fork: false,
  ...over,
});

const repo = (over: Partial<Repo> = {}): Repo => ({ ...toRepo(api(), null), ...over });

describe('selectResumeRepos', () => {
  it('keeps repos with the topic, A to Z', () => {
    const list = [api({ name: 'zeta' }), api({ name: 'alpha' }), api({ name: 'nope', topics: ['vite'] })];
    expect(selectResumeRepos(list).map((r) => r.name)).toEqual(['alpha', 'zeta']);
  });

  it('skips archived repos, forks and repos without topics', () => {
    const list = [api({ name: 'a', archived: true }), api({ name: 'b', fork: true }), api({ name: 'c', topics: undefined })];
    expect(selectResumeRepos(list)).toEqual([]);
  });
});

describe('toRepo', () => {
  it('maps the API fields', () => {
    expect(toRepo(api({ homepage: 'https://demo.vercel.app' }), { tag_name: 'v1.2', published_at: '2026-12-16T10:30:00Z' })).toEqual({
      name: 'demo',
      url: 'https://github.com/Nathani21/demo',
      description: 'A demo.',
      homepage: 'https://demo.vercel.app',
      language: 'TypeScript',
      release: { tag: 'v1.2', date: '2026-12-16' },
    });
  });

  it('turns an empty homepage and a missing description into null and ""', () => {
    const r = toRepo(api({ homepage: '  ', description: null }), null);
    expect(r.homepage).toBeNull();
    expect(r.description).toBe('');
    expect(r.release).toBeNull();
  });

  it('keeps a release without a publish date', () => {
    expect(toRepo(api(), { tag_name: 'v0.1', published_at: null }).release).toEqual({ tag: 'v0.1', date: null });
  });
});

describe('sameRepos', () => {
  it('ignores order', () => {
    expect(sameRepos([repo({ name: 'a' }), repo({ name: 'b' })], [repo({ name: 'b' }), repo({ name: 'a' })])).toBe(true);
  });

  it('notices a changed detail', () => {
    expect(sameRepos([repo()], [repo({ homepage: 'https://x.vercel.app' })])).toBe(false);
  });
});

describe('buildRepoData', () => {
  const previous = { updated: '2026-12-01', repos: [repo()] };

  it('keeps the previous data, date included, when nothing changed', () => {
    const r = buildRepoData([repo()], previous, '2026-12-16');
    expect(r).toEqual({ ok: true, changed: false, data: previous });
  });

  it('stamps today when something changed', () => {
    const r = buildRepoData([repo({ description: 'New.' })], previous, '2026-12-16');
    expect(r.ok && r.changed && r.data.updated).toBe('2026-12-16');
  });

  it('works with no previous data', () => {
    expect(buildRepoData([repo()], null, '2026-12-16').ok).toBe(true);
  });

  it('refuses to empty the resume', () => {
    expect(buildRepoData([], previous, '2026-12-16').ok).toBe(false);
  });
});

describe('renderRepoFile', () => {
  it('writes a file whose data passes the resume validator', () => {
    const data = { updated: '2026-12-16', repos: [toRepo(api(), { tag_name: 'v1.0', published_at: '2026-12-16T00:00:00Z' })] };
    const text = renderRepoFile(data);
    expect(text).toContain('export const REPO_DATA: unknown = ');
    const json = text.slice(text.indexOf('= ') + 2, text.lastIndexOf(';'));
    expect(parseRepoData(JSON.parse(json))).toEqual({ ok: true, value: data });
  });
});
