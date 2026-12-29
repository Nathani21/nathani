import './style.css';
import { CREDENTIALS, formatIssued, newestFirst, safeHttpsUrl } from './credentials';
import { REPO_DATA } from './data/repos';
import { EDUCATION, LANGUAGES, PERSON, SKILLS, SUMMARY, describe, orderRepos, parseRepoData, projectStatus } from './resume';
import { squeeze } from './scroll';
import { mountCharacter } from './stage';
import { isSkipped, TOGGLE, visitUrl } from './visits';

document.documentElement.classList.add('js');

function el<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as unknown as T;
}

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let still = motionQuery.matches;

// Headline words rise in one by one
let wordIndex = 0;
for (const node of document.querySelectorAll<HTMLElement>('.split')) {
  node.innerHTML = (node.textContent ?? '')
    .trim()
    .split(' ')
    .map((w) => `<span class="w"><span>${esc(w)}</span></span>`)
    .join(' ');
  for (const word of node.querySelectorAll<HTMLElement>('.w > span')) word.style.setProperty('--i', String(wordIndex++));
}

/** Reveal a list one item after another. Set from code, because the security policy blocks style attributes. */
function stagger(list: HTMLElement): void {
  [...list.querySelectorAll<HTMLElement>(':scope > .rv')].forEach((item, i) => {
    item.style.transitionDelay = `${i * 80}ms`;
  });
}

// Projects
type Project = { n: string; d: string; s: string; t: 'live' | 'code' | 'in progress'; u: string };
const projects: Project[] = [
  { n: 'portfolens', d: 'A portfolio dashboard where an AI agent decides which views to show you. Live demo on sample data.', s: 'FastAPI · Next.js · A2UI · Gemini', t: 'live', u: 'https://portfolens-nathani.vercel.app' },
  { n: 'glyphchat', d: 'An end-to-end encrypted, emoji-only messenger with a retro pager look. The key stays in the chat link, so the relay can’t read a word. Or an emoji.', s: 'TypeScript · Web Crypto · WebSockets · Redis', t: 'live', u: 'https://glyphchat-nathani.vercel.app' },
  { n: 'floor-control', d: 'Decides which AI agent speaks next in a group chat, or none, so agents stop talking over each other.', s: 'Python · FastAPI · OpenRouter', t: 'live', u: 'https://floor-control-nathani.onrender.com' },
  { n: 'keysmith', d: 'An agent skill that audits code for cryptography mistakes, explains each one and fixes it with a test.', s: 'Python · agent skill', t: 'in progress', u: 'https://github.com/Nathani21/keysmith' },
];
el('rows').innerHTML = projects
  .map((p) => {
    const live = p.t === 'live';
    return `<a class="row rv" href="${esc(p.u)}"><h3>${esc(p.n)}</h3><p>${esc(p.d)}<small>${esc(p.s)}</small></p><span class="tag ${live ? 'live' : ''}">${esc(p.t)}${live ? ' ↗' : ''}</span></a>`;
  })
  .join('');
stagger(el('rows'));

// Credentials wall
el('creds').innerHTML = newestFirst(CREDENTIALS)
  .map((c) => {
    const url = safeHttpsUrl(c.verifyUrl);
    const verify = url
      ? `<a class="verify" href="${esc(url)}" target="_blank" rel="noopener noreferrer">verify ↗</a>`
      : '';
    return `<article class="cred rv"><span class="seal" aria-hidden="true">証</span><div><h3>${esc(c.title)}</h3><p>${esc(c.issuer)}</p><p class="kind">${esc(c.kind)} · <time datetime="${esc(c.issued)}">${esc(formatIssued(c.issued))}</time></p></div>${verify}</article>`;
  })
  .join('');
stagger(el('creds'));

// Resume
{
  const data = parseRepoData(REPO_DATA);
  const projects = data.ok
    ? orderRepos(data.value.repos)
        .map((r) => {
          const status = projectStatus(r);
          const live = r.homepage ? safeHttpsUrl(r.homepage) : null;
          const repoUrl = safeHttpsUrl(r.url);
          const meta = [r.language, r.release?.tag].filter((x): x is string => Boolean(x)).map(esc).join(' · ');
          const links = [
            live ? `<a href="${esc(live)}" target="_blank" rel="noopener noreferrer">live ↗</a>` : '',
            repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">code ↗</a>` : '',
          ].join('');
          return `<li class="rproj"><div class="rhead"><h4>${esc(r.name)}</h4><span class="tag ${status === 'live' ? 'live' : ''}">${esc(status)}</span></div><p>${esc(describe(r))}</p><p class="rmeta">${meta}<span class="rlinks">${links}</span></p></li>`;
        })
        .join('')
    : `<li class="rproj"><p>${esc(data.error)}. The full list is on GitHub.</p></li>`;
  el('resume-body').innerHTML = `
    <header class="rtop">
      <h3>${esc(PERSON.name)} <span>(${esc(PERSON.goesBy)})</span></h3>
      <p>${esc(PERSON.location)} · <a href="mailto:${esc(PERSON.email)}">${esc(PERSON.email)}</a> · <a href="${esc(PERSON.github)}">GitHub</a> · <a href="${esc(PERSON.x)}">X</a></p>
    </header>
    <p class="rsummary">${esc(SUMMARY)}</p>
    <h4 class="rlabel">Projects</h4>
    <ul class="rprojects">${projects}</ul>
    <h4 class="rlabel">Skills</h4>
    <dl class="rskills">${SKILLS.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <h4 class="rlabel">Education</h4>
    <p><b>${esc(EDUCATION.school)}</b> · ${esc(EDUCATION.degree)} · ${esc(EDUCATION.years)}</p>
    <h4 class="rlabel">Languages</h4>
    <p>${esc(LANGUAGES)}</p>
    ${data.ok ? `<p class="rupdated">Project details refreshed from GitHub · <time datetime="${esc(data.value.updated)}">${esc(formatIssued(data.value.updated))}</time></p>` : ''}`;
}

// Ticker
const story =
  'somewhere in japan there is a word for people like this: shokunin, the craftsperson who repeats one small thing until it is right. i am trying to build software that way. a pull request at a time, tests before features, a green check before a merge, and a look at the live site on my phone after every deploy. so far: a portfolio dashboard an ai agent lays out, an emoji-only messenger, and a floor controller for multi-agent ai chat. next: a skill that catches cryptography mistakes. built in lagos, shipped to the internet.';
el('tick').innerHTML = `<span>${story}</span><span aria-hidden="true">${story}</span>`;

// Scroll reveals
const reveals = document.querySelectorAll<HTMLElement>('.rv');
if ('IntersectionObserver' in window && !still) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }
    },
    { threshold: 0.15 },
  );
  reveals.forEach((r) => io.observe(r));
} else {
  reveals.forEach((r) => r.classList.add('in'));
}

// The character (3D, see stage.ts)
const k1 = el('k1');
const k2 = el('k2');
const character = mountCharacter({
  box: el('me'),
  canvas: el<HTMLCanvasElement>('me3d'),
  bubble: el('say'),
  still,
  onFrame(mx, my) {
    k1.style.transform = `translate(${-mx * 18}px,${-my * 10}px)`;
    k2.style.transform = `translate(${-mx * 28}px,${-my * 14}px)`;
  },
});
el('hi').addEventListener('click', () => character.act('wave'));
for (const a of document.querySelectorAll<HTMLElement>('[data-react]')) {
  a.addEventListener('pointerenter', () => {
    if (!still) character.act('surprise');
  });
}

// Follow the reduced-motion setting live, not just at page load
motionQuery.addEventListener('change', (e) => {
  still = e.matches;
  character.setStill(still);
  if (still) {
    k1.style.transform = '';
    k2.style.transform = '';
  }
});

// The first screen squeezes into a header bar while the page scrolls
const hero = document.querySelector<HTMLElement>('.hero');
const ticker = document.querySelector<HTMLElement>('.ticker');
if (hero && ticker) {
  let queued = false;
  const fit = (): void => {
    queued = false;
    const style = getComputedStyle(hero);
    const full = hero.offsetHeight;
    // CSS decides whether there is a bar at all (not in short windows or under reduced motion)
    const bar = style.position === 'sticky' ? full + parseFloat(style.top) : full;
    const { progress, lift, scale } = squeeze(scrollY, full, bar, ticker.offsetHeight);
    hero.style.setProperty('--p', progress.toFixed(4));
    hero.style.setProperty('--lift', `${lift}px`);
    hero.style.setProperty('--s', scale.toFixed(4));
    hero.classList.toggle('compact', progress > 0.12);
  };
  const queue = (): void => {
    if (!queued) requestAnimationFrame(fit);
    queued = true;
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  motionQuery.addEventListener('change', queue);
  fit();
}

// Lagos clock
const clock = el('clock');
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' });
const tickClock = (): void => {
  clock.textContent = fmt.format(new Date());
};
tickClock();
setInterval(tickClock, 15000);

// Count the visit (see visits.ts). An image request needs no script or cookies, and may fail quietly.
function readSkip(): boolean {
  const skipped = isSkipped(location.hash, () => localStorage);
  // Take the toggle out of the address, so a reload doesn't flip the choice back
  if (location.hash === TOGGLE) history.replaceState(history.state, '', location.pathname + location.search);
  return skipped;
}
const visit = visitUrl(location.host, document.referrer, readSkip());
if (visit) new Image().src = visit;
// The toggle also works when the page is already open
addEventListener('hashchange', readSkip);
