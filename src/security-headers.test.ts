import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import config from '../vercel.json';

const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

const [rule] = config.headers;
const headers = new Map(rule.headers.map((h) => [h.key, h.value]));
const policy = new Map(
  (headers.get('Content-Security-Policy') ?? '').split(';').map((part) => {
    const [name, ...values] = part.trim().split(/\s+/);
    return [name, values] as const;
  }),
);

describe('security headers', () => {
  it('cover every page and file', () => {
    expect(config.headers).toHaveLength(1);
    expect(rule.source).toBe('/(.*)');
  });

  it('block everything that is not listed', () => {
    expect(policy.get('default-src')).toEqual(["'none'"]);
    for (const name of ['base-uri', 'form-action', 'frame-ancestors']) expect(policy.get(name)).toEqual(["'none'"]);
  });

  it('allow only our own code and images, plus Google Fonts and the visit counter', () => {
    for (const name of ['script-src', 'worker-src']) expect(policy.get(name)).toEqual(["'self'"]);
    expect(policy.get('style-src')).toEqual(["'self'", 'https://fonts.googleapis.com']);
    expect(policy.get('img-src')).toEqual(["'self'", 'https://nathani.goatcounter.com']);
    expect(policy.get('font-src')).toEqual(['https://fonts.gstatic.com']);
  });

  it('set the other protections', () => {
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(headers.get('Permissions-Policy')).toContain('camera=()');
  });
});

describe('the page works under that policy', () => {
  it('has no inline scripts, styles or event handlers in index.html', () => {
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/i);
    expect(html).not.toMatch(/<style/i);
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('writes no inline styles from code', () => {
    expect(Object.keys(sources)).toContain('./main.ts');
    for (const code of Object.values(sources)) expect(code).not.toMatch(/\sstyle=["'`]/);
  });

  it('loads stylesheets only from hosts the policy allows', () => {
    const links = [...html.matchAll(/<link[^>]*>/g)].map(([tag]) => tag).filter((tag) => tag.includes('rel="stylesheet"'));
    expect(links.length).toBeGreaterThan(0);
    for (const tag of links) {
      const host = new URL(/href="([^"]+)"/.exec(tag)?.[1] ?? '', 'https://self.invalid').origin;
      expect(['https://self.invalid', ...(policy.get('style-src') ?? [])]).toContain(host);
    }
  });
});
