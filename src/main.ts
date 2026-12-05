import './style.css';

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
type Project = { n: string; d: string; s: string; t: 'live' | 'code' | 'building'; u: string };
const projects: Project[] = [
  { n: 'ghostink', d: 'Seal a message with real encryption, then hide it in a link, a QR code or a photo.', s: 'TypeScript · Web Crypto · Vite · Vercel', t: 'live', u: 'https://ghostink-nathani.vercel.app' },
  { n: 'portfolens', d: 'A portfolio dashboard where an AI agent decides which views to show you.', s: 'FastAPI · Next.js · A2UI · Gemini', t: 'live', u: 'https://portfolens-nathani.vercel.app' },
  { n: 'zoneboard', d: 'A world clock board for people working across time zones.', s: 'TypeScript · Vite · Vercel', t: 'code', u: 'https://github.com/Nathani21' },
  { n: 'headway', d: 'The NYC subway timetable replayed as generative art, every train a glowing particle.', s: 'TypeScript · Canvas · GTFS', t: 'building', u: 'https://github.com/Nathani21' },
];
el('rows').innerHTML = projects
  .map((p, i) => {
    const live = p.t === 'live';
    return `<a class="row rv" style="transition-delay:${i * 80}ms" href="${esc(p.u)}"><h3>${esc(p.n)}</h3><p>${esc(p.d)}<small>${esc(p.s)}</small></p><span class="tag ${live ? 'live' : ''}">${esc(p.t)}${live ? ' ↗' : ''}</span></a>`;
  })
  .join('');

// Ticker
const story =
  'somewhere in japan there is a word for people like this: shokunin, the craftsperson who repeats one small thing until it is right. i am trying to build software that way. a pull request at a time, tests before features, a green check before a merge, and a look at the live site on my phone after every deploy. so far: an encryption toy that hides messages in photos, an ai-built portfolio dashboard, a world clock, and a subway map that breathes. built in lagos, shipped to the internet.';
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

// ---- The character ----
type Mouth = 'n' | 's' | 'o';
type Hand = 'open' | 'peace' | 'point';
type Gesture = {
  hand?: Hand;
  wave?: boolean;
  ang?: number;
  mouth: Mouth;
  lid: number;
  brow: number;
  tilt: number;
  look?: [number, number];
  say: string;
};
type GestureName = 'wave' | 'peace' | 'point' | 'think' | 'ship' | 'surprise';

const G: Record<GestureName, Gesture> = {
  wave: { hand: 'open', wave: true, ang: -10, mouth: 's', lid: 12, brow: -2, tilt: -4, say: 'oh hey, you made it' },
  peace: { hand: 'peace', ang: -6, mouth: 's', lid: 12, brow: 0, tilt: 7, say: 'one pr at a time' },
  point: { hand: 'point', ang: -18, mouth: 'o', lid: 2, brow: -6, tilt: -2, say: 'psst, the work is below' },
  think: { mouth: 'n', lid: 5, brow: -5, tilt: -8, look: [-0.6, -1], say: 'hmm, what to build next' },
  ship: { hand: 'open', wave: true, ang: -14, mouth: 's', lid: 12, brow: -3, tilt: 5, say: 'merged. deployed. ✓' },
  surprise: { mouth: 'o', lid: 1, brow: -7, tilt: 0, say: 'ooh, where to?' },
};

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

type State = { hr: number; hx: number; lift: number; ang: number; brow: number; lid: number; px: number; py: number };
const S: State = { hr: 0, hx: 0, lift: 0, ang: 0, brow: 0, lid: 8, px: 0, py: 0 };
const T: State = { ...S };

let mx = 0;
let my = 0;
let waving = false;
let blinkUntil = 0;
let look: [number, number] | null = null;
let mouthNow: Mouth = 'n';

function setMouth(m: Mouth): void {
  if (m === mouthNow) return;
  mouthNow = m;
  for (const k of Object.keys(mouths) as Mouth[]) mouths[k].style.display = k === m ? '' : 'none';
}

function setHand(h: Hand): void {
  for (const k of Object.keys(hands) as Hand[]) hands[k].style.display = k === h ? '' : 'none';
}

let endTimer = 0;
function act(name: GestureName, ms = 2800): void {
  const g = G[name];
  clearTimeout(endTimer);
  if (g.hand) {
    setHand(g.hand);
    T.lift = 1;
    T.ang = g.ang ?? 0;
  } else {
    T.lift = 0;
  }
  waving = (g.wave ?? false) && !still;
  setMouth(g.mouth);
  T.lid = g.lid;
  T.brow = g.brow;
  T.hr = g.tilt;
  look = g.look ?? null;
  say.textContent = g.say;
  say.classList.add('on');
  endTimer = window.setTimeout(rest, ms);
}

function rest(): void {
  T.lift = 0;
  waving = false;
  setMouth('n');
  T.lid = 8;
  T.brow = 0;
  T.hr = 0;
  look = null;
  say.classList.remove('on');
}

addEventListener(
  'pointermove',
  (e) => {
    mx = (e.clientX / innerWidth) * 2 - 1;
    my = (e.clientY / innerHeight) * 2 - 1;
  },
  { passive: true },
);

// Under reduced motion, jump straight to each pose instead of easing into it
const lerp = (a: number, b: number, k: number): number => (still ? b : a + (b - a) * k);
const f = (n: number): string => n.toFixed(2);

function frame(now: number): void {
  const t = now / 1000;
  const idle = still ? 0 : 1;
  const lx = look ? look[0] : mx;
  const ly = look ? look[1] : my;
  const blinking = now < blinkUntil;

  S.hr = lerp(S.hr, T.hr + lx * 5 * idle + Math.sin(t * 0.9) * 1.6 * idle, 0.08);
  S.hx = lerp(S.hx, lx * 6 * idle, 0.08);
  S.lift = lerp(S.lift, T.lift, 0.14);
  S.ang = lerp(S.ang, T.ang, 0.12);
  S.brow = lerp(S.brow, T.brow, 0.2);
  S.lid = lerp(S.lid, blinking ? 24 : T.lid, blinking ? 0.6 : 0.25);
  S.px = lerp(S.px, lx * 6, 0.15);
  S.py = lerp(S.py, ly * 4, 0.15);

  const breath = Math.sin(t * 1.7) * 1.6 * idle;
  body.setAttribute('transform', `translate(0 ${f(breath)})`);
  head.setAttribute('transform', `translate(${f(S.hx)} ${f(breath * 1.3 + Math.abs(S.hr) * 0.2)}) rotate(${f(S.hr)} 200 300)`);
  arm.setAttribute('transform', `translate(${f(110 + S.hx * 0.5)} ${f(640 - S.lift * 190)}) rotate(${f(S.ang)})`);
  armIn.setAttribute('transform', `rotate(${f(waving ? Math.sin(t * 11) * 16 * S.lift : 0)} 0 0)`);
  brows.setAttribute('transform', `translate(0 ${f(S.brow)})`);
  lidL.setAttribute('height', f(S.lid));
  lidR.setAttribute('height', f(S.lid));
  for (const p of pupils) p.setAttribute('transform', `translate(${f(S.px)} ${f(S.py)})`);
  if (idle) {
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

const order: GestureName[] = ['peace', 'think', 'point', 'ship', 'wave'];
let orderIndex = 0;
let loopTimer = 0;
const next = (): GestureName => order[orderIndex++ % order.length];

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
    waving = false;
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