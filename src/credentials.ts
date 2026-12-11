// Credentials shown on the certificate wall. Pure data and helpers: no DOM, so it can be tested.
// Describe each one exactly as the issuer does: a course completion badge is not a certification.

export type CredentialKind = 'Course completion badge' | 'Certificate of completion' | 'Professional certification';

export type Credential = {
  title: string;
  issuer: string;
  kind: CredentialKind;
  /** Date issued, as YYYY-MM-DD */
  issued: string;
  /** The issuer's public verification page (https only) */
  verifyUrl: string;
};

export const CREDENTIALS: Credential[] = [
  {
    title: 'AI Fluency: Framework and foundations',
    issuer: 'Claude Academy (Anthropic)',
    kind: 'Course completion badge',
    issued: '2026-12-10',
    verifyUrl: 'https://academy.claude.com/verify/12ca355dc984ed95210655b45b8a647c',
  },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-10" → "Dec 2026". Throws RangeError for anything that isn't a real calendar date. */
export function formatIssued(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new RangeError(`Issued date must be YYYY-MM-DD, got "${iso}"`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    throw new RangeError(`Not a real date: "${iso}"`);
  }
  return `${MONTHS[mo - 1]} ${y}`;
}

/** The URL if it is a well-formed https link, otherwise null (so a placeholder or javascript: link never renders). */
export function safeHttpsUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Newest first; ties keep their original order. Returns a new array. */
export function newestFirst(list: readonly Credential[]): Credential[] {
  return [...list].sort((a, b) => b.issued.localeCompare(a.issued));
}
