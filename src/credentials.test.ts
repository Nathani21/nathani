import { describe, expect, it } from 'vitest';
import { CREDENTIALS, formatIssued, newestFirst, safeHttpsUrl } from './credentials';
import type { Credential } from './credentials';

describe('formatIssued', () => {
  it('shows month and year', () => {
    expect(formatIssued('2026-12-10')).toBe('Dec 2026');
    expect(formatIssued('2027-01-01')).toBe('Jan 2027');
  });

  it.each(['10-12-2026', '2026-12', '2026-13-01', '2026-02-30', 'soon', ''])('rejects %s', (bad) => {
    expect(() => formatIssued(bad)).toThrow(RangeError);
  });
});

describe('safeHttpsUrl', () => {
  it('keeps https links', () => {
    expect(safeHttpsUrl('https://example.com/badge/123')).toBe('https://example.com/badge/123');
  });

  it.each(['', 'PASTE_YOUR_BADGE_LINK', 'http://example.com', 'javascript:alert(1)', 'ftp://example.com'])(
    'refuses %s',
    (bad) => {
      expect(safeHttpsUrl(bad)).toBeNull();
    },
  );
});

describe('newestFirst', () => {
  const make = (title: string, issued: string): Credential => ({
    title,
    issued,
    issuer: 'x',
    kind: 'Course completion badge',
    verifyUrl: 'https://example.com',
  });

  it('puts the latest first without changing the input', () => {
    const list = [make('old', '2025-03-01'), make('new', '2026-12-10'), make('mid', '2026-01-15')];
    expect(newestFirst(list).map((c) => c.title)).toEqual(['new', 'mid', 'old']);
    expect(list[0].title).toBe('old');
  });
});

describe('CREDENTIALS', () => {
  it.each(CREDENTIALS)('$title is complete and verifiable', (c) => {
    expect(c.title.trim()).not.toBe('');
    expect(c.issuer.trim()).not.toBe('');
    expect(() => formatIssued(c.issued)).not.toThrow();
    expect(safeHttpsUrl(c.verifyUrl)).not.toBeNull();
  });

  it('describes the Claude Academy course as a badge, not a certification', () => {
    const fluency = CREDENTIALS.find((c) => c.title.startsWith('AI Fluency'));
    expect(fluency?.kind).toBe('Course completion badge');
  });
});
