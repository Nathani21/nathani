// The resume section: fixed facts written by hand, plus project data the nightly workflow
// refreshes from GitHub (src/data/repos.ts). Pure data and helpers, no DOM, so it can be tested.
// Rules (see the profile doc): no phone number, no grades, never a deleted project.

export type Release = { tag: string; date: string | null };

export type Repo = {
  name: string;
  url: string;
  description: string;
  homepage: string | null;
  language: string | null;
  release: Release | null;
};

export type RepoData = { updated: string; repos: Repo[] };

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export type Status = 'live' | 'released' | 'in progress';

export const PERSON = {
  name: 'Luwaji Ebunoluwa Nathaniel',
  goesBy: 'Nathan',
  location: 'Lagos, Nigeria',
  email: 'ghostprotocole21@proton.me',
  github: 'https://github.com/Nathani21',
  x: 'https://x.com/NoobLabs_21',
};

export const SUMMARY =
  'Computer Science student at the University of Lagos, building toward software engineering in fintech. ' +
  'I build financial and AI software with security designed in. Every project ships through pull requests, ' +
  'CI, branch protection and automated code review.';

export const SKILLS: ReadonlyArray<readonly [string, string]> = [
  ['Languages', 'TypeScript, JavaScript, Python, SQL, HTML, CSS'],
  ['Frameworks', 'FastAPI, Next.js, React, React Native (Expo), Vite, Tailwind CSS'],
  ['Security', 'Applied cryptography (Web Crypto, AES-GCM), security headers, input validation'],
  ['AI', 'OpenRouter, Gemini API, Ollama, structured outputs, A2UI, agent skills'],
  ['Testing and delivery', 'pytest, Vitest, Jest, GitHub Actions, Vercel, Render, WebSockets'],
  ['Practices', 'Pull-request workflow, CI, branch protection, code review, versioned releases'],
];

export const EDUCATION = {
  school: 'University of Lagos',
  degree: 'B.Sc. Computer Science (five-year programme)',
  years: '2023 – 2028 (expected)',
};

export const LANGUAGES = 'English (fluent). Interested in French and Japanese.';

/** Order projects appear in; repos not listed here follow, A to Z */
export const PROJECT_ORDER = ['portfolens', 'glyphchat', 'floor-control', 'subnaira', 'keysmith', 'salut', 'pelagic-cartographer', 'shizuka', 'nathani', 'aman-concierge'];

/**
 * Hand-written lines that replace a repo's GitHub description on the resume.
 * Use one when the GitHub description is out of date or overclaims.
 */
export const BLURBS: Readonly<Record<string, string>> = {
  portfolens:
    'Stock portfolio dashboard where you ask a question and an AI agent decides which components to show, rendered with Google’s A2UI protocol. FastAPI on Render, Next.js on Vercel; live demo on sample prices.',
  glyphchat:
    'End-to-end encrypted, emoji-only messenger with a retro pager look. AES-256-GCM in the browser, single-use invites and encrypted history; the relay (Node, WebSockets, Redis) can’t read messages. 286 tests.',
  subnaira:
    'Mobile subscription tracker for Nigeria: every subscription in naira, dollar charges at your own rate, reminders before each charge. React Native (Expo).',
  'floor-control':
    'Decides which AI agent speaks next in a multi-agent chat, or none, and compares strategies with metrics.',
  'aman-concierge':
    'Early prototype of a real-time AI concierge interface, running on simulated events for now. An independent concept, not affiliated with Aman Group.',
  keysmith: 'An agent skill that audits code for cryptography mistakes, explains each one and fixes it with a test.',
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD that exists on the calendar (rejects 2026-02-30) */
function isRealDate(iso: string): boolean {
  if (!DATE.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Validate the generated data before showing it. Bad entries are an error, not a crash. */
export function parseRepoData(raw: unknown): Result<RepoData> {
  if (!isObj(raw)) return { ok: false, error: 'Repo data is not an object' };
  if (typeof raw.updated !== 'string' || !isRealDate(raw.updated)) return { ok: false, error: 'Missing or bad "updated" date' };
  if (!Array.isArray(raw.repos)) return { ok: false, error: '"repos" is not a list' };
  const repos: Repo[] = [];
  for (const [i, r] of raw.repos.entries()) {
    if (!isObj(r)) return { ok: false, error: `Repo ${i} is not an object` };
    const { name, url, description, homepage, language, release } = r;
    if (typeof name !== 'string' || !/^[A-Za-z0-9._-]+$/.test(name)) return { ok: false, error: `Repo ${i} has a bad name` };
    if (typeof url !== 'string' || !url.startsWith('https://github.com/')) return { ok: false, error: `${name}: bad repo URL` };
    if (typeof description !== 'string') return { ok: false, error: `${name}: description must be text` };
    if (!isStrOrNull(homepage) || !isStrOrNull(language)) return { ok: false, error: `${name}: bad homepage or language` };
    let rel: Release | null = null;
    if (release !== null) {
      if (!isObj(release) || typeof release.tag !== 'string' || !isStrOrNull(release.date)) {
        return { ok: false, error: `${name}: bad release` };
      }
      if (release.date !== null && !isRealDate(release.date)) return { ok: false, error: `${name}: bad release date` };
      rel = { tag: release.tag, date: release.date };
    }
    repos.push({ name, url, description, homepage, language, release: rel });
  }
  return { ok: true, value: { updated: raw.updated, repos } };
}

/** live = has a website; released = has a GitHub release; otherwise in progress */
export function projectStatus(repo: Repo): Status {
  if (repo.homepage) return 'live';
  if (repo.release) return 'released';
  return 'in progress';
}

/** Preferred order first, then everything else A to Z. Returns a new array. */
export function orderRepos(repos: readonly Repo[], order: readonly string[] = PROJECT_ORDER): Repo[] {
  const rank = new Map(order.map((n, i) => [n, i]));
  return [...repos].sort((a, b) => {
    const ra = rank.get(a.name) ?? Infinity;
    const rb = rank.get(b.name) ?? Infinity;
    return ra === rb ? a.name.localeCompare(b.name) : ra - rb;
  });
}

/** The hand-written line if there is one, else GitHub's description, else a neutral fallback */
export function describe(repo: Repo, blurbs: Readonly<Record<string, string>> = BLURBS): string {
  const own = Object.hasOwn(blurbs, repo.name) ? blurbs[repo.name] : undefined;
  return own ?? (repo.description.trim() || 'Details on GitHub.');
}
