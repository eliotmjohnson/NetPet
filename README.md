# Net Pet

Your very own tiny square pet that lives in your browser.

Net Pet is a little dog-like square who lives in a cozy 3D room and needs food, water, love, play, sleep, baths, and walks. They wander around their room on their own, nap when they're tired, beg at an empty bowl, bring you the ball, sulk when ignored, and get the zoomies when they're happy. Every pet has its own personality, remembers what you did together (they even dream about it and keep a diary), learns when you usually visit, and grows up: from a tiny puppy with big ears to a grown-up, and one day a gray-muzzled senior. Their progress (needs, bond, learned tricks, stats) is saved in your browser's `localStorage`, and time keeps passing while you're away.

## Installing

Net Pet is an installable app that runs full screen and works offline. In Chrome or Edge, use the **Install** button in the header (or the install icon in the address bar). On iPhone or iPad, tap **Install** in the header for the steps (**Share → Add to Home Screen**). Installing is worth it on iOS: Safari can clear a website's data after a week without a visit, but not a Home Screen app's. On Android, use **Install app** from the browser menu.

## Playing

- **Tap or stroke the pet** to pet them. Click anywhere in the room and they'll come over (if they like you enough).
- **Feed / Water** fill the bowls. Your pet eats and drinks on their own when they're hungry or thirsty, even while the page is closed.
- **Treat** is a quick snack, but too many in 10 minutes gives them a tummy ache.
- **Play** throws the ball (you can also click the ball). They chase it and bring it back. You can also pick the ball up: drag it, then flick to throw it, or let go slowly to put it down where you like. It stays there, even after a reload.
- **Walk** takes them outside. Skip walks for too long and there will be accidents to **Clean** up.
- **Bath** keeps them clean (they're not thrilled about it).
- **Train** teaches tricks. Success depends on your bond and their mood. Learned tricks get shown off on their own.
- **Lights off** puts them to bed. They also nap on their own when tired, and they're sleepier at night.
- Rename your pet by clicking their name. Under **Pet profile** (the **Profile** tab on a phone), meet their personality, and open their diary, tricks, memories and fur color.

On a phone held upright, Net Pet works like an iOS app: the room fills the screen, and the care buttons are in a sheet at the bottom. Pull it up to see all the buttons and the needs, or tap the room to put it back down. **Care** / **Profile** at the top of the sheet switches between the buttons and the pet profile. The profile's pages slide up as sheets; tap **Done** or swipe them down to close them.

The pet never dies. If neglected, they just get sad, and they forgive you when you come back.

## Spec and QA

[`SPEC.md`](SPEC.md) is the product spec: every requirement has an ID and an acceptance check, plus a smoke test and a full regression checklist. Keep it in step with the code: update the spec and the docs in the same commit as any change that affects them. Every change also gets a code review, a spec review and a QA pass before it's committed: the definition of done and the docs checklist are in [`CLAUDE.md`](CLAUDE.md).

Two automated suites check the requirements by ID:

- **Fast checks** (`tests/fast.mjs`) run the app's logic straight in Node and check that the docs and the offline cache list every file. They take about a second and need nothing installed. GitHub runs them on every push and pull request.
- **The browser suite** (`tests/qa.cjs`) drives the app in headless Chromium and takes a few minutes. GitHub runs it, with the fast checks, on every pull request and before every deploy.

```bash
npm run test:fast                                  # fast checks only, no setup
npm install && npx playwright install chromium     # once, for the browser suite
npm test                                           # both: run this before you merge
```

## How it works

Plain HTML, CSS, and JavaScript modules. No build step. The only runtime library is Three.js, vendored in `vendor/` (Playwright is only used by the tests).

| File | What it does |
| --- | --- |
| `index.html` | Page layout: room, pet, needs, actions, profile, the care sheet and the profile's sheets |
| `style.css` | Page layout, panels, and the clickable overlays over the 3D room |
| `js/needs.js` | Need decay rates, moods, bond levels, tricks |
| `js/state.js` | Saving and loading `localStorage` (`netpet:v1`), offline catch-up (up to 3 days) |
| `js/brain.js` | Autonomous behavior: picks what to do next based on needs, mood, personality, and time of day |
| `js/mind.js` | The pet's inner life: personality traits, memories and dreams, favorite thing, your visiting routine, and the diary |
| `js/growth.js` | Growing up: life stages from the pet's age, how it looks and behaves at each |
| `js/icons.js` | Net Pet's own icon set (inline SVG) and the pet's mood faces |
| `js/pet-view.js` | The 3D pet, its poses and movement, the ball, messes, speech bubbles and particles |
| `js/room3d.js` | The 3D room (Three.js): floor, walls, furniture, lighting, camera |
| `js/pwa.js` | Service worker registration, Install and full-screen button |
| `js/nav.js` | iOS-style navigation: the pull-up care sheet on phones, and the sheets that slide up and swipe away |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline cache, app manifest, app icons |
| `vendor/` | Three.js (MIT), the only runtime library |
| `js/main.js` | Wires buttons, petting, reactions to you (cursor, tab switching, idle), and the game loop |
| `tests/fast.mjs` | Fast checks against `SPEC.md`: the app's logic in Node, the docs and the spec's markers |
| `tests/qa.cjs` | Browser QA against `SPEC.md`: drives the app in headless Chromium |

## Running locally

ES modules need to be served over HTTP:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploying

`.github/workflows/pages.yml` runs the full QA on every push to `main` and, once it passes, publishes the repository root to GitHub Pages. If QA fails, the site keeps the previous version. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions** once. GitHub Pages on a private repository needs a paid plan; a public repository works on any plan.
