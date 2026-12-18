import './style.css';
import { createCycle, initialState, poseFor, REST_POSE, step, transforms } from './character';
import type { GestureName, Hand, Mouth, Pose, State } from './character';
import { CREDENTIALS, formatIssued, newestFirst, safeHttpsUrl } from './credentials';
import { REPO_DATA } from './data/repos';
import { EDUCATION, LANGUAGES, PERSON, SKILLS, SUMMARY, describe, orderRepos, parseRepoData, projectStatus } from './resume';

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
    .map((w) => `<span class="w"><span style="--i:${wordIndex++}">${esc(w)}</span></span>`)
    .join(' ');
}

// Projects
type Project = { n: string; d: string; s: string; t: 'live' | 'code' | 'in progress'; u: string };
const projects: Project[] = [
  { n: 'portfolens', d: 'A portfolio dashboard where an AI agent decides which views to show you. Live demo on sample data.', s: 'FastAPI · Next.js · A2UI · Gemini', t: 'live', u: 'https://portfolens-nathani.vercel.app' },
  { n: 'glyphchat', d: 'An end-to-end encrypted, emoji-only messenger with a retro pager look. The key lives only in the invite link, so the relay sees nothing but ciphertext.', s: 'TypeScript · Web Crypto · WebSockets · Redis', t: 'live', u: 'https://glyphchat-nathani.vercel.app' },
  { n: 'floor-control', d: 'Decides which AI agent speaks next in a group chat, or none, so agents stop talking over each other.', s: 'Python · FastAPI · OpenRouter', t: 'in progress', u: 'https://github.com/Nathani21/floor-control' },
  { n: 'keysmith', d: 'An agent skill that audits code for cryptography mistakes, explains each one and fixes it with a test.', s: 'Python · agent skill', t: 'in progress', u: 'https://github.com/Nathani21/keysmith' },
];
el('rows').innerHTML = projects
  .map((p, i) => {
    const live = p.t === 'live';
    return `<a class="row rv" style="transition-delay:${i * 80}ms" href="${esc(p.u)}"><h3>${esc(p.n)}</h3><p>${esc(p.d)}<small>${esc(p.s)}</small></p><span class="tag ${live ? 'live' : ''}">${esc(p.t)}${live ? ' ↗' : ''}</span></a>`;
  })
  .join('');

// Credentials wall
el('creds').innerHTML = newestFirst(CREDENTIALS)
  .map((c, i) => {
    const url = safeHttpsUrl(c.verifyUrl);
    const verify = url
      ? `<a class="verify" href="${esc(url)}" target="_blank" rel="noopener noreferrer">verify ↗</a>`
      : '';
    return `<article class="cred rv" style="transition-delay:${i * 80}ms"><span class="seal" aria-hidden="true">証</span><div><h3>${esc(c.title)}</h3><p>${esc(c.issuer)}</p><p class="kind">${esc(c.kind)} · <time datetime="${esc(c.issued)}">${esc(formatIssued(c.issued))}</time></p></div>${verify}</article>`;
  })
  .join('');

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
  'somewhere in japan there is a word for people like this: shokunin, the craftsperson who repeats one small thing until it is right. i am trying to build software that way. a pull request at a time, tests before features, a green check before a merge, and a look at the live site on my phone after every deploy. so far: a portfolio dashboard an ai agent lays out and an emoji-only messenger. next: a floor controller for multi-agent ai chat, and a skill that catches cryptography mistakes. built in lagos, shipped to the internet.';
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

// ---- The character (logic in character.ts, DOM wiring here) ----
const head = el<SVGGElement>('head');
const body = el<SVGGElement>('body');
const arm = el<SVGGElement>('arm');
const armIn = el<SVGGElement>('armIn');
const brows = el<SVGGElement>('brows');
const lidL = el<SVGRectElement>('lidL');
const lidR = el<SVGRectElement>('lidR');
const say = el('say');
const k1 = el('k1');
const k2 = el('k2');
const pupils = document.querySelectorAll<SVGGElement>('.pup');
const mouths: Record<Mouth, SVGGElement> = { n: el('mN'), s: el('mS'), o: el('mO') };
const hands: Record<Hand, SVGGElement> = { open: el('fOpen'), peace: el('fPeace'), point: el('fPoint') };

let S: State = initialState();
let pose: Pose = REST_POSE;
let mx = 0;
let my = 0;
let blinkUntil = 0;

function show(next: Pose): void {
  pose = next;
  for (const k of Object.keys(mouths) as Mouth[]) mouths[k].style.display = k === next.mouth ? '' : 'none';
  if (next.hand) for (const k of Object.keys(hands) as Hand[]) hands[k].style.display = k === next.hand ? '' : 'none';
  if (next.say) {
    say.textContent = next.say;
    say.classList.add('on');
  } else {
    say.classList.remove('on');
  }
}

let endTimer = 0;
function act(name: GestureName, ms = 2800): void {
  clearTimeout(endTimer);
  show(poseFor(name, still));
  endTimer = window.setTimeout(() => show(REST_POSE), ms);
}

addEventListener(
  'pointermove',
  (e) => {
    mx = (e.clientX / innerWidth) * 2 - 1;
    my = (e.clientY / innerHeight) * 2 - 1;
  },
  { passive: true },
);

function frame(now: number): void {
  const f = { t: now / 1000, mx, my, blinking: now < blinkUntil, still };
  S = step(S, pose, f);
  const tr = transforms(S, f, pose.waving);
  body.setAttribute('transform', tr.body);
  head.setAttribute('transform', tr.head);
  arm.setAttribute('transform', tr.arm);
  armIn.setAttribute('transform', tr.armIn);
  brows.setAttribute('transform', tr.brows);
  lidL.setAttribute('height', tr.lid);
  lidR.setAttribute('height', tr.lid);
  for (const p of pupils) p.setAttribute('transform', tr.pupils);
  if (!still) {
    k1.style.transform = `translate(${-mx * 18}px,${-my * 10}px)`;
    k2.style.transform = `translate(${-mx * 28}px,${-my * 14}px)`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let blinkTimer = 0;
function blink(): void {
  blinkUntil = performance.now() + 130;
  blinkTimer = window.setTimeout(blink, 2200 + Math.random() * 3000);
}
if (!still) blink();

const next = createCycle();
let loopTimer = 0;
function schedule(ms: number): void {
  clearTimeout(loopTimer);
  if (still) return;
  loopTimer = window.setTimeout(() => {
    if (!document.hidden) act(next());
    schedule(6500);
  }, ms);
}
if (!still) setTimeout(() => act('wave', 3200), 1500);
schedule(8000);

// Follow the reduced-motion setting live, not just at page load
motionQuery.addEventListener('change', (e) => {
  still = e.matches;
  clearTimeout(blinkTimer);
  if (still) {
    clearTimeout(loopTimer);
    show({ ...pose, waving: false });
    k1.style.transform = '';
    k2.style.transform = '';
  } else {
    blink();
    schedule(6500);
  }
});

const me = el('me');
const poke = (): void => {
  act(next());
  schedule(7000);
};
me.addEventListener('click', poke);
me.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    poke();
  }
});
el('hi').addEventListener('click', () => {
  act('wave');
  schedule(7000);
});
for (const a of document.querySelectorAll<HTMLElement>('[data-react]')) {
  a.addEventListener('pointerenter', () => {
    act('surprise', 1400);
    schedule(6000);
  });
}

// Lagos clock
const clock = el('clock');
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' });
const tickClock = (): void => {
  clock.textContent = fmt.format(new Date());
};
tickClock();
setInterval(tickClock, 15000);
