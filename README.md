![Tests](https://github.com/Nathani21/nathani/actions/workflows/tests.yml/badge.svg)

<p align="center">
  <img src="docs/logo.svg" alt="職人 logo: white kanji on a red tile" width="180">
</p>

# nathani

My personal site: an animated version of me in front of a giant 職人, my projects and my credentials. Built with Vite and TypeScript, no framework.

**Live:** https://nathani-nathani.vercel.app

Move your cursor and his eyes follow it. Click him, or press **say hi**, for a new gesture.

<p align="center">
  <img src="docs/demo.gif" alt="A 3D character in a black varsity jacket waves, gives a peace sign, then shrinks into the header as the page scrolls" width="720">
</p>

## What 職人 means

**職人** (*shokunin*) is a craftsperson who keeps refining one craft. That's how I try to build software: small pull requests, tests before features, a green check before every merge. The section headings use kanji too: 作品 (*sakuhin*, works), 流儀 (*ryūgi*, my way of doing things) and 資格 (*shikaku*, qualifications).

## Privacy

The site has no cookies and no forms. It counts visits with [GoatCounter](https://www.goatcounter.com): one small request per page load, saying which project was opened and which site you came from (for example `https://github.com`, never the page). As with any request, your browser also sends its IP address and browser version; GoatCounter uses them to tell repeat visits apart, without cookies. To opt out in your browser, open the site once with `#toggle-goatcounter` at the end of the address; that choice is the only thing the site saves. If your browser blocks site storage, the choice lasts for that page load only; blocking `goatcounter.com` works everywhere. Fonts load from Google Fonts, so Google sees the request for them, and Vercel, the host, serves the page.

## Features

- A 3D clay-style character of me, drawn live with WebGL2 and no 3D library. He breathes, blinks, follows your cursor with his eyes and then his head, and plays gestures with speech bubbles (wave, peace sign, thinking, adjusting his glasses, pointing, thumbs up)
- The first screen squeezes into a small header as you scroll, with the character still moving in it, and grows back when you return
- Click, tap or keyboard (Enter or Space) for the next gesture
- Headline words rise in, the kanji stamp in, sections reveal as you scroll, and a ticker runs along the bottom of the first screen
- **Reduced motion respected live:** if your system asks for less motion, the character stands still and poses snap instead of animating, even if you change the setting while the page is open
- Project list, a credentials wall where every card links to the issuer's verification page, and a live Lagos clock
- A resume section built from data: fixed facts in `src/resume.ts`, project details in `src/data/repos.ts`, regenerated from GitHub with one command
- Light and dark themes follow your system

## Run locally

Needs Node 26.

```bash
npm ci
npm run dev
```

## Run tests

```bash
npm test
```

129 tests: 38 for the character's animation logic, 15 for the 3D model, 16 for the credentials data, 6 for the shrinking header, 7 for the security headers, 7 for the visit counter, 23 for the resume and 17 for the resume data generator.

## How it works

- **`src/sculpt.ts`** is the 3D model, written as math. Each part (skull, nose, afro, glasses, varsity jacket, hands) is a signed distance function, which melts shapes together like clay. Surface nets turn them into triangles, in a Web Worker, when the page loads, so there is no model file to download.
- **`src/character.ts`** holds the animation as pure functions with no DOM access. A gesture is a few key poses; damped springs carry every joint between them, so he anticipates, overshoots and settles. Arms are placed with two-bone inverse kinematics. Time, pointer position and the reduced-motion setting are passed in, which keeps it testable.
- **`src/mouth.ts`** rebuilds the lips every frame from four numbers (width, opening, smile, smirk), so one expression flows into the next.
- **`src/renderer.ts`** draws it with WebGL2: soft shadows, skin that glows a little at shadow edges, and hair made of thin shells.
- **`src/stage.ts`** connects him to the page: the frame loop, the pointer, timers and the speech bubble. It stops drawing off screen, draws fewer pixels on slow devices, and shows a flat illustration when WebGL2 is missing.
- **`src/scroll.ts`** works out how far the first screen has squeezed into the header. CSS does the rest with a sticky element and three variables, so nothing below it jumps.
- **`src/credentials.ts`** holds the credentials. A test fails if any of them lacks a real `https` verification link, so a card can't go live without proof behind it.
- **Resume data comes from GitHub.** `npm run update:resume` runs `scripts/update-repos.ts`, which reads my repos tagged with the `resume` topic and their latest releases and rebuilds `src/data/repos.ts` (only if something changed). I commit the result in a normal pull request. Tag a repo with `resume` to add it; delete it or remove the topic to drop it.
- **`src/visits.ts`** decides whether a visit counts (only on the live site, not on previews or in browsers that opted out) and builds the one request that counts it.
- **`vercel.json`** sends the security headers. The Content Security Policy blocks everything except this site's own files, Google Fonts and the visit counter, and tests keep it strict and keep inline styles and scripts out of the page.
- **Icons** are vector shapes made from Noto Sans CJK, so they look the same everywhere without loading a font.

## Roadmap

- Count visits to my other projects in the same dashboard

## Credits

- Layout and spirit inspired by a mascot site Eugene Y. (eugene_mindset on X) shared in October 2026. The character, kanji, copy and code here are my own.
- Kanji in the icons: Noto Sans CJK JP, under the SIL Open Font License. Page fonts: Inter Tight, Noto Sans JP and Courier Prime from Google Fonts.

## License

[MIT](LICENSE)
