![Tests](https://github.com/Nathani21/nathani/actions/workflows/tests.yml/badge.svg)

<p align="center">
  <img src="docs/logo.svg" alt="職人 logo: white kanji on a red tile" width="180">
</p>

# nathani

My personal site: an animated version of me in front of a giant 職人, my projects and my credentials. Built with Vite and TypeScript, no framework.

**Live:** https://nathani-nathani.vercel.app

Move your cursor and his eyes follow it. Click him, or press **say hi**, for a new gesture.

<p align="center">
  <img src="docs/demo.gif" alt="The animated character waving in front of the red kanji 職人" width="720">
</p>

## What 職人 means

**職人** (*shokunin*) is a craftsperson who keeps refining one craft. That's how I try to build software: small pull requests, tests before features, a green check before every merge. The section headings use kanji too: 作品 (*sakuhin*, works), 流儀 (*ryūgi*, my way of doing things) and 資格 (*shikaku*, qualifications).

## Privacy

The site has no analytics, no cookies and no forms, and it saves nothing in your browser. Fonts load from Google Fonts, so Google sees the request for them, and Vercel, the host, serves the page.

## Features

- An SVG character of me who breathes, blinks, follows your cursor with his head and eyes, and plays gestures with speech bubbles (wave, peace sign, thinking, pointing, celebrating)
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

85 tests: 29 for the character's animation logic, 16 for the credentials data, 23 for the resume and 17 for the resume data generator.

## How it works

- **`src/character.ts`** holds the animation as pure functions with no DOM access. `poseFor` turns a gesture into target values, `step` eases every value one frame toward its target, and `transforms` turns the state into SVG attribute strings. Time, pointer position and the reduced-motion setting are passed in, which keeps it testable.
- **`src/main.ts`** wires it to the page: one `requestAnimationFrame` loop, the pointer listener, timers for blinking and the gesture cycle, and a listener on the reduced-motion media query.
- **`src/credentials.ts`** holds the credentials. A test fails if any of them lacks a real `https` verification link, so a card can't go live without proof behind it.
- **Resume data comes from GitHub.** `npm run update:resume` runs `scripts/update-repos.ts`, which reads my repos tagged with the `resume` topic and their latest releases and rebuilds `src/data/repos.ts` (only if something changed). I commit the result in a normal pull request. Tag a repo with `resume` to add it; delete it or remove the topic to drop it.
- **Icons** are vector shapes made from Noto Sans CJK, so they look the same everywhere without loading a font.

## Roadmap

- Security headers (a strict Content Security Policy)
- Career-path flashcards
- A visitor dashboard across my projects

## Credits

- Layout and spirit inspired by a mascot site Eugene Y. (eugene_mindset on X) shared in October 2026. The character, kanji, copy and code here are my own.
- Kanji in the icons: Noto Sans CJK JP, under the SIL Open Font License. Page fonts: Inter Tight, Noto Sans JP and Courier Prime from Google Fonts.

## License

[MIT](LICENSE)
