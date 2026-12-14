# Net Pet: Product Spec

Status: **v1.14**, matches `main` as of 2026-12-14. Live at https://eliotmjohnson.github.io/NetPet/.

This is the source of truth for what Net Pet does. Product decisions, code changes and QA all start here.

**How to use this spec**
- Every requirement has an ID (`NP-AREA-NN`) and a pass/fail **acceptance** check. A requirement is met only when its acceptance check passes.
- 🤖 after an ID means the automated QA suites (`npm test`, §21) check it. Everything else is checked by hand.
- A change is done only when it meets the **Definition of done** in `CLAUDE.md`: code review, spec review and QA, all passed.
- Changing behavior? Update the requirement here **in the same commit** as the code, add or update its check where it can be automated (`tests/fast.mjs` for logic that needs no page, `tests/qa.cjs` for the rest), and add a line to the change log (§22).
- New requirement: add it to the right section with the next free number. IDs are never reused or renumbered. If a requirement is dropped, keep its row, mark it **Removed in vX.Y** and say why.
- Exact text in quotes (status lines, labels, button text) must match. Speech-bubble lines are picked at random from a set, so QA checks that a bubble appears, not its exact words, unless a line is quoted as the only one.
- Numbers (rates, thresholds, timings) are part of the requirement. Changing one is a behavior change.
- Keep the spec and docs true. A change isn't done until everything describing it is updated in the same commit: this spec, its change log, `README.md`, the code map (§21) and, if the look changed, the screenshots in `docs/media/`. `CLAUDE.md` has the full checklist. If you find a doc that's already wrong, fix it.

- [1. Product overview](#1-product-overview)
- [2. Glossary and conventions](#2-glossary-and-conventions)
- [3. Platform and non-functional requirements](#3-platform-and-non-functional-requirements)
- [4. Layout](#4-layout)
- [5. The 3D room](#5-the-3d-room)
- [6. Installable full-screen app](#6-installable-full-screen-app)
- [7. Needs](#7-needs)
- [8. Mood](#8-mood)
- [9. Bond](#9-bond)
- [10. Care actions](#10-care-actions)
- [11. Direct interactions](#11-direct-interactions)
- [12. Autonomous behavior, personality and memory](#12-autonomous-behavior-personality-and-memory)
- [13. Sleep, lights and time of day](#13-sleep-lights-and-time-of-day)
- [14. Tricks and training](#14-tricks-and-training)
- [15. Accidents and messes](#15-accidents-and-messes)
- [16. Persistence and time away](#16-persistence-and-time-away)
- [17. Pet profile](#17-pet-profile)
- [18. Accessibility](#18-accessibility)
- [19. Deployment](#19-deployment)
- [20. Future ideas](#20-future-ideas)
- [21. QA guide](#21-qa-guide)
- [22. Change log](#22-change-log)

---

## 1. Product overview

Net Pet is a single-page browser toy: a small, square, dog-like pet that lives in a 3D room on the page, seen from above at an angle like a cut-away dollhouse (the isometric view of life-sim games). The owner keeps it fed, watered, loved, entertained, rested, clean and walked. The pet acts on its own, reacts to the owner, learns tricks, and grows a bond with them. Each pet has its own personality, remembers what you did together (and keeps a diary of it), learns when you usually visit, and grows up: it starts as a puppy and gets older, day by day. It keeps living (needs keep changing) while the page is closed.

**Goals**
- Feels alive: the pet is always doing something, reacts to the owner, and has a visible mood.
- Low stakes: the pet never dies or runs away. Neglect makes it sad; care makes it happy again.
- Worth coming back to: time passes while away, and bond and tricks accumulate over days.
- Zero setup: open the page and play. No accounts, no server, no build step.

**Non-goals (for now; see §20 for ideas)**
- No accounts, cloud sync, or sharing between devices or browsers.
- No sound.
- No multiple pets at once.
- No notifications while the page is closed.
- No monetization: no ads, purchases or nagging to come back.
- No tracking: no analytics, no accounts, nothing about the owner or the pet leaves the device (NP-PLAT-08).

## 2. Glossary and conventions

| Term | Meaning |
| --- | --- |
| Need | One of 7 meters, 0–100 (100 = fully satisfied). |
| Stage / room | The `#stage` area where the 3D room is drawn. Positions across the room are in % (0 = left wall, 100 = right edge); the pet also moves in depth (back wall to front edge). |
| Behavior | One thing the pet is doing (wander, eat, fetch…). Only one runs at a time; starting a new one cancels the current one. |
| Locked | While a walk is in progress, all action buttons are disabled and no other behavior can start. |
| Landmark | A fixed spot on the floor in front of an object, given as % across the room: bed 13, window 42, food bowl 66, water bowl 78, door 93. |
| Tone | The feel of the current mood (great, good, ok or bad), from the mood table in §8. It changes the pet's ears and tail and the training odds. |
| Care panel | Everything except the header, the room and the status line: needs, action buttons, pet profile and footer. On portrait phones it is the care sheet (NP-UI-15), pulled up from the bottom edge, with a Care / Profile switch at the top: Care (actions and needs) and Profile (the pet profile and footer). |
| Sheet | A panel that slides up over the app, like an iOS sheet, with a title and "Done" (NP-UI-14). The profile's Diary, Tricks, Memories and Fur color open in sheets. |
| Overlay | An invisible button that sits over a 3D object (pet, ball, mess) so it can be clicked, focused and read by screen readers (NP-3D-04). |
| Installed | Running as an app added to the home screen or desktop, not in a browser tab (§6). |
| Status line | `#status`. Announces what just happened; clears itself 5 s after the last message. |
| Speech bubble | `#bubble` above the pet. Text varies (picked at random from a set); QA should check that a bubble appears, not its exact words, unless a line is quoted as fixed below. |
| Save | `localStorage` key `netpet:v1`. |


## 3. Platform and non-functional requirements

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-PLAT-01 | Runs as static files (HTML, CSS, ES modules). No build step. The only runtime dependency is Three.js (r187), vendored as one file in `vendor/` with its license; no CDN and no network requests besides the page's own files. | Serving the repo root with any static server works; the Network tab shows only same-origin requests. |
| NP-PLAT-02 | Works in current Chrome, Safari, Firefox and Edge, desktop and mobile, with WebGL. Without WebGL, see NP-3D-05. | Smoke test (§21) passes in each. |
| NP-PLAT-03 🤖 | No errors or warnings in the console during normal use. | Console is clean through the full smoke test. |
| NP-PLAT-04 🤖 | Responsive from 320 px to desktop widths, with no horizontal scrolling. On portrait phones (NP-UI-15) the action buttons are 3 per row and the needs list is two columns, or one column below 360 px wide; other screens below 420 px wide have one column of needs and 3 buttons per row. Landscape screens 600 px or wider use the side-by-side layout (NP-PWA-08). | At 320, 375 and 1280 px, `scrollWidth <= innerWidth`; layout as stated. |
| NP-PLAT-05 | If `localStorage` is unavailable (private mode, quota), the pet still works for the visit; saving fails silently. | With storage throwing, the page loads and plays with no uncaught errors. |
| NP-PLAT-06 | Animations are smooth (driven by `requestAnimationFrame`); a backgrounded tab does not cause jumps larger than 0.1 s of movement per frame when it returns. | Switch tabs for 1 min and return: the pet doesn't teleport across the room. |
| NP-PLAT-07 | Needs update once per second while open. | Watch a bar for 60 s: it moves in small steps, about once a second. |
| NP-PLAT-08 | Privacy: the pet's data stays in this browser. No analytics, tracking, cookies, ads or third-party scripts, and nothing is sent anywhere. | Play for a while with the Network tab open: only requests for the app's own files. |

## 4. Layout

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-UI-01 | Header shows the brand (paw icon, "Net Pet"), the editable pet name, the age (NP-UI-08), bond hearts and title, the mood, and on the right the Install / Full screen button (when shown, NP-PWA-06). The mood is plain text on its own line under the age and bond: the pet's face (NP-UI-12) and the mood's label, with no box or shadow, so it doesn't look like a button; a long label is cut short with "…" if it must be. On short landscape screens it sits at the end of the one-line header. On portrait phones the header is a nav bar: no brand line, a translucent bar over the top safe area, and the Install / Full screen button shows only its icon. | All present on load. The mood has no background or shadow. At 390×844 the nav bar has no brand line and an icon-only button. |
| NP-UI-02 | The room (NP-3D-01) shows a window (sky depends on time of day), picture frame, door, floor, rug, bed, lamp, toy basket, food bowl, water bowl, ball, messes (if any) and the pet. | All present. |
| NP-UI-03 🤖 | Needs card shows 7 rows in this order: Food, Water, Love, Fun, Energy, Clean, Potty, each with an icon and a bar. | Order and labels match. |
| NP-UI-04 🤖 | Action row has 9 buttons in this order: Feed, Water, Treat, Play, Walk, Bath, Train, Lights off, Clean. | Order and labels match. |
| NP-UI-05 | Status line sits right below the room. In landscape it is under the room, at the bottom of the left side. On portrait phones it floats over the top of the room as a small white card, shown only while it has text. | Present; empty when nothing has happened for 5 s. |
| NP-UI-06 | "Pet profile" is a grouped list in the style of iOS settings. First a group of 4 rows, each with an icon and a chevron, that open sheets (NP-UI-14): Diary; Tricks, showing "N of 6 learned"; Memories; Fur color, showing the pet's face in its fur color and the color's name ("Peach"). Then the Personality group (NP-PROF-06), shown in the list, and "Adopt a new pet…" (NP-PROF-04) as a red row on its own. Replaces the collapsible section of v1.9. | On a new pet: rows Diary, Tricks "0 of 6 learned", Memories, Fur color "Peach"; each opens its sheet. |
| NP-UI-07 | Footer, at the end of the pet profile, reads "Your pet lives in this browser and keeps living while you're away. Come back and visit!" | Text matches. |
| NP-UI-08 🤖 | The header reads the age, without the life stage: "Born today" on day 0, then "1 day old", "N days old" (whole days since adoption). The life stage is in the profile (NP-PROF-06). Each part of the line wraps as a whole, never in the middle. | New pet: "Born today". Set `born` back 5 days: "5 days old". |
| NP-UI-09 | Need bars: width equals the rounded value in %. Below 25 the row is styled as low (warning), 25–54 as mid, 55+ normal. | Set a need to 20, 40, 80: row gets `low`, `mid`, neither. |
| NP-UI-10 | Food and water bowls show how full they are (0–3 portions): the food mound and the water level shrink, and an empty bowl looks empty. | Bowl contents shrink as the pet eats. |
| NP-UI-11 | The pet's speech bubble floats above the pet wherever it is, and stays inside the stage near the left and right edges. | Pet near the left wall or the door: bubble isn't clipped. |
| NP-UI-13 | **Removed in v1.11.** Portrait phones had a tab bar at the bottom with Care and Profile tabs. It took height the room needed, so the two moved into a switch at the top of the care sheet (NP-UI-15). | — |
| NP-UI-14 🤖 | Sheets: Diary (NP-PROF-05), Tricks (NP-PROF-02), Memories (NP-PROF-03) and Fur color (NP-PROF-01) each open in a sheet with the title in the middle and "Done" on the right. On portrait phones a sheet slides up from the bottom edge, full width, with a grabber, up to 88% of the screen tall; elsewhere it's a card in the middle, up to 80% tall. Its content scrolls inside it. It closes with Done, Escape, a tap outside it, or a swipe down on its title bar: past 80 px, or a quick flick (over 0.5 px per ms and 20 px); a shorter, slower drag snaps it back. Closing slides it back down. While it's open the rest of the app can't be used, but it isn't dimmed (for now); on phones the sheet has a shadow along its top edge. Opened from the keyboard, focus starts on Done; opened by a tap or click, focus starts on the sheet itself, so no focus ring shows; either way Tab reaches Done, and closing puts focus back on the row that opened it. The "Add to Home Screen" help (NP-PWA-09) is a sheet too. | Tap Tricks: the sheet shows, focus is on the sheet, with no ring. Open it with Enter: focus is on Done. Done, Escape and a tap above it each close it, and focus is back on the row. Swipe it down slowly 30 px: it stays; 160 px: it closes. Flick it down 60 px in 64 ms: it closes. |
| NP-UI-15 🤖 | Portrait phones (portrait, under 600 px wide) get an iOS-style app shell: one screen that never scrolls, with the nav bar (NP-UI-01), the room filling the rest of the screen, the status line floating over the room (NP-UI-05), and the care sheet pulled up from the bottom edge over the bottom of the room, like Apple Maps. The sheet and its content reach the bottom edge: the sheet has no bottom padding, so what it cuts off at peek or half runs right to the edge, and no room is kept for the home indicator, which floats over the sheet. Care and Profile keep their own space at their end for when they scroll at full. At the top of the sheet: a grabber, then a Care / Profile switch (an iOS segmented control; a tab list, so ←/→, Home and End move between them). Care shows the action buttons first, then the needs; Profile shows the pet profile (NP-UI-06) and footer. The app always opens on Care with the sheet at peek. The sheet has three heights: **peek**, the grabber, the switch and the first row of buttons (Feed, Water, Treat); **half**, the whole of Care's 9 buttons, or Profile's first group of rows; **full**, up to 8 px under the nav bar, where the content scrolls. The room is sized to the space above the sheet at peek. Moving the sheet: a finger drag anywhere on it at peek or half (at full, only on the grabber) moves it once the finger has moved 8 px, so a tap with a little wobble is still a tap; let go and it settles at the nearest height, or one height up or down after a quick flick (over 0.5 px per ms). The grabber is a button that steps it up a height, and from full back to peek. Choosing Care or Profile raises it from peek to half; choosing the one already selected toggles peek and half. A tap in the room lowers it to peek, and so does tapping a care action, so you see the pet do it (from the keyboard it stays put, so the focused button stays in view). Focusing a button it hides (Tab) raises it to show it. Everywhere else (landscape, tablets in portrait, desktop) there is no sheet, grabber or switch: care and profile show together, as before. | At 390×844 and 320×568: the page doesn't scroll, the sheet is at the bottom edge at peek with Feed, Water and Treat showing, and the room is at least 55% of the height under the nav bar. The grabber steps peek → half (9 buttons) → full (needs too) → peek. By finger: a 5 px wobble on Feed feeds; a slow 150 px drag up raises the sheet without feeding; a 75 px flick down in 64 ms from full goes to half. A tap in the room lowers it; focusing Lights off raises it. From there, Water by Enter leaves it up; tapping Water lowers it to peek. Profile shows the profile; ← goes back. With a 34 px home-indicator area, the sheet still has no bottom padding. At 1280×800 there is no sheet. |
| NP-UI-12 🤖 | Net Pet has its own icon set (`js/icons.js`), drawn in one style: inline SVG on a 24-unit grid, rounded ink outlines, the app's pastel fills. Every icon in the app is one of these: the brand, action buttons, need rows, bond hearts, the mood (the pet's own face, in its fur color, with an expression for each mood), the install button, the profile (rows, traits, tricks), the walk banner, the install help and the particles over the pet. No emoji are used anywhere in the interface, including speech-bubble lines. Without WebGL, a mess is drawn with the same set's mess icon. | Load the page, feed and pet: every button, need, particle and the mood use an icon from the set; no file of the app contains an emoji. |

## 5. The 3D room

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-3D-01 🤖 | The room is drawn in 3D (WebGL, Three.js) as a cut-away diorama: a wooden plank floor on a visible slab, a back wall and a left wall with striped wallpaper and a rail, and no front or right walls, so the whole room is visible. Objects: window with curtains and a plant on the sill, door with frame and knob, bed with cushion and pillow, standing lamp, round rug, toy basket, picture frame with a bone, food and water bowls. The pet, ball and messes are 3D too. Objects cast soft shadows on the floor. | Load the page: all items are present and shaded, not flat. |
| NP-3D-02 | The camera is fixed: orthographic, looking down at the room from the front-right (isometric). The whole room always fits the stage at any size. On portrait phones the stage fills the screen between the nav bar and the care sheet at its lowest (NP-UI-15); on other portrait screens it is 5:4, at most 60% of the window height and at least 250 px tall; in landscape it fills the left side at full height (NP-PWA-08). | At 320, 375 and 580 px wide (portrait) and 1280×800 (landscape), no part of the room is cut off. |
| NP-3D-03 | Lighting follows the time of day (NP-TIME-01): the window shows a dawn, day, dusk or night sky (with sun, clouds, moon or stars); the room is dimmer and bluer at night; the bedside lamp glows at dusk and night. With the lights off, the room goes dark blue, the lamp is off, and only moonlight from the window remains. | Fake the clock to each phase; toggle the lights. |
| NP-3D-04 | The pet, ball and each mess have an invisible button that follows them on screen, so clicking or tapping the 3D object, dragging the ball (NP-ACT-PLAY-04), keyboard focus and screen readers all work. Where the ball and the pet overlap on screen, the pet's button is on top, but a press right on the drawn ball (within 16 px of its center) goes to the ball, so the ball can still be grabbed or tapped at the pet's feet. The speech bubble and particles (hearts, sparkles, zzz and the other icons) appear over the object they belong to. | Click the pet, ball and a mess where they're drawn; each reacts. With the ball at the pet's feet after a fetch, tap the ball: it's thrown, and the pet isn't called over. Tab to each: a focus ring shows on the object. |
| NP-3D-05 🤖 | Without WebGL, the page doesn't break: a note says "Your browser can't show the 3D room, but your pet is still here.", every button still works and needs, mood and saving still run. | Launch with WebGL disabled: no errors; Feed and petting work. |
| NP-3D-06 | The pet moves anywhere on the floor, not only left and right. Landmarks are fixed spots in front of their object. It walks to the clicked floor spot (NP-INT-ROOM-01), fetches the ball wherever it lands, and turns to face where it's going. When idle it turns toward you (the camera) unless it's looking at something (a bowl, the window, the cursor). On a walk it goes out through the door and is hidden while outside; it comes back in through the door. It lies on the bed when it sleeps there. | Watch each case. |
| NP-3D-07 | The pet is a 3D rounded-cube puppy with floppy ears, four legs, a tail, a face (eyes with highlights, cheeks, snout, nose, mouth) and a side spot. Fur color (NP-PROF-01) recolors the body and legs; ears, tail and spot are a darker shade. Every pose is distinct: idle (breathing), walk and run (leg swing, bob), sit, beg, eat, sniff, sleep (lying down, legs tucked), jump, spin, chase (tail), roll, play dead (on its back), wiggle, shake, stretch, bark, paw, high five, sulk (facing away, ears down), bath (foam bubbles). Eyes show normal, closed, half, happy and wide, and blink. The tail wags faster when excited and slowly when the mood is bad; ears droop when the mood is bad. | Trigger each pose (most through actions and tricks); compare to the list. |
| NP-3D-08 | Rendering stays smooth: one shadow-casting light, pixel ratio capped at 2, no per-frame allocations that grow over time. | Leave the page open 10 minutes: animation stays smooth and memory doesn't keep rising. |

## 6. Installable full-screen app

Net Pet is a Progressive Web App: it can be installed to the home screen or desktop, opens full screen like a native app, and works offline.

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-PWA-01 🤖 | `manifest.webmanifest` is linked from the page and declares: name and short name "Net Pet", a description, `start_url` and `scope` "./" (so it works from a sub-path such as GitHub Pages), `display` "fullscreen" with `display_override` ["fullscreen", "standalone"] (browsers that can't do full screen fall back to standalone), any orientation, and the page's cream color as theme and background color. | Chrome DevTools → Application → Manifest shows no errors or warnings, and the app is installable. |
| NP-PWA-02 🤖 | Icons are the pet's face on a soft pink background: 192 px and 512 px (purpose "any") and a 512 px maskable icon with the face inside the safe zone. A 32 px favicon and a 180 px Apple touch icon are provided too. | Each file exists at its declared size; the maskable icon looks right in a circle mask (maskable.app or DevTools). |
| NP-PWA-03 🤖 | A service worker (`sw.js`) caches every file the app needs (page, styles, scripts, Three.js, icons) on first visit. It answers from the cache right away and refreshes the cache from the network in the background, checking with the server rather than the browser's HTTP cache, so updates arrive on the next launch. Old caches are deleted when a new version activates. Only the app's own address maps to the cached app page; other pages (such as README.md) are fetched as themselves. | After one visit, reload: the page is controlled by the service worker. |
| NP-PWA-04 🤖 | Once visited, the app opens and runs fully offline, including the 3D room. | Visit, go offline, reload: everything works. |
| NP-PWA-05 🤖 | iOS: an Apple touch icon, `apple-mobile-web-app-capable`, the "default" status bar style (dark clock and battery on the app's cream color, so they stay readable), and `viewport-fit=cover`, so "Add to Home Screen" opens as an app with no Safari bars, edge to edge in landscape. | Add to Home Screen on an iPhone: opens with the icon and no Safari bars; the clock and battery are readable. |
| NP-PWA-06 🤖 | In a browser tab, the header shows one button on the right: "Install" with the download icon when the browser offers installing (it opens the browser's install prompt), otherwise "Full screen" with the full-screen icon where the browser supports it (toggles full screen; the button becomes "Exit" with the exit icon). On iPhone and iPad, where no browser offers either, the button is "Install" with the phone icon and opens the help in NP-PWA-09. Otherwise no button shows. | Chrome desktop: Install shows. After installing, or in a browser without install support, Full screen shows and works. |
| NP-PWA-07 🤖 | When running as an installed app, the button is hidden and the page fills the screen (`100dvh`). Installed or in a tab, the app feels native: no text selection or long-press callouts (except in the name field), no browser menu on a long press in the room, no pull-to-refresh or rubber-band scrolling, no double-tap zoom. | Install and launch: no browser UI, nothing selectable by long-press, no bounce. |
| NP-PWA-08 🤖 | Layout fits any screen and respects the notch and home-indicator safe areas on every side, except under the care sheet on portrait phones, whose content runs down into the home-indicator area (NP-UI-15). Portrait phones: the app shell of NP-UI-15, one screen with no page scroll. Other portrait screens: the room on top, care below (page scrolls). Landscape at 600 px or wider (tablets, desktops, and phones on their side, including small ones): the app fills exactly one screen with no page scroll; the room fills the left side at full height and the care panel (needs, actions, profile) is on the right and scrolls on its own, with the status line under the room. On short landscape screens (500 px tall or less) the header is compact (no brand line, smaller name and chips) so the room gets the height. | At 1280×800, 1180×820, 844×390, 750×342 and 667×375: room beside the panel, nothing off screen, page doesn't scroll. At 390×844 and 320×568: the phone shell (NP-UI-15), nothing off screen, page doesn't scroll. |
| NP-PWA-09 🤖 | iPhone and iPad (any browser, not installed): "Install" (NP-PWA-06) opens a sheet, "Add Net Pet to your Home Screen", with the steps (Share, or the ••• menu, then Add to Home Screen, then Add) and why it's worth it: full screen, offline, and the pet's save is kept. "Got it" closes it. It is a sheet (NP-UI-14), so a swipe down, Escape or a tap outside closes it too. | On an iPhone in Safari, tap Install: the sheet shows the steps; Got it closes it. Follow them: Net Pet is on the Home Screen. |
| NP-PWA-10 🤖 | Touch-friendly: stroking the pet with a finger pets it (NP-INT-PET-01) instead of scrolling the page; every button (including Care / Profile, the care sheet's grabber, the profile rows, "Done" and the fur color swatches) is at least 44 × 44 px; a finger drag on the care sheet (NP-UI-15) or a sheet's title bar moves the sheet, not the page; the name field's keyboard capitalizes words and shows "Done", which finishes renaming and closes the keyboard. The app asks the browser to keep its save even when storage runs low. | On a phone: stroke the pet up and down (it's petted, the page doesn't move); rename the pet and tap Done. |

## 7. Needs

Seven needs, each clamped to 0–100.

| Need | Label | Icon | Drain per minute (awake) | Starting value |
| --- | --- | --- | --- | --- |
| hunger | Food | food (kibble in a bowl) | 0.35 | 75 |
| thirst | Water | water (a drop) | 0.45 | 75 |
| love | Love | heart | 0.30 | 60 |
| fun | Fun | ball | 0.40 | 70 |
| energy | Energy | bolt | 0.22 (gains 1.5/min while asleep) | 85 |
| hygiene | Clean | bubbles | 0.08 + 0.12 per mess on the floor | 95 |
| bladder | Potty | tree | 0.32 | 90 |

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-NEED-01 | While the page is open, needs drain at the rates above. | Over 10 min awake with nothing else happening, hunger drops about 3.5 (±1). |
| NP-NEED-02 | While asleep, hunger, thirst, love, fun and bladder drain at 40% speed, and energy rises 1.5/min. Hygiene is not slowed. | Over 10 min asleep: energy +15, hunger about −1.4. |
| NP-NEED-03 | Each mess on the floor adds 0.12/min to the hygiene drain. | With 4 messes, hygiene drops about 0.56/min. |
| NP-NEED-04 | All needs are always within 0–100, including after loading a save with bad values (missing, negative, >100, non-numeric → 0). | Save with `hunger: 500`, `thirst: "x"`: loads as 100 and 0. |
| NP-NEED-05 | When bladder reaches 0, an accident happens (§15). | See NP-MESS-01. |

## 8. Mood

Mood is shown in the header (NP-UI-01) as the pet's face, in its fur color, with the mood's expression (NP-UI-12), and the label. It also tints the pet (tone: great / good / ok / bad). It is chosen by the first matching rule:

| Order | Condition | Mood | Tone |
| --- | --- | --- | --- |
| 1 | Asleep | Sleeping | ok |
| 2 | Tummy ache active (§10 Treat) | Tummy ache | bad |
| 3 | Food < 22 | Hungry | bad |
| 4 | Water < 22 | Thirsty | bad |
| 5 | Potty < 18 | Needs to go out | bad |
| 6 | Energy < 15 | Sleepy | ok |
| 7 | Love < 22 | Lonely | bad |
| 8 | Fun < 22 | Bored | ok |
| 9 | Clean < 18 | Stinky | ok |
| 10 | Average of all 7 needs > 82 | Over the moon | great |
| 11 | Average > 64 | Happy | good |
| 12 | Average > 45 | Content | good |
| 13 | Otherwise | Sad | bad |

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-MOOD-01 | Mood follows the table above, in priority order. | Set needs to hit each row; the chip shows the matching mood. E.g. hunger 10 and thirst 10 → Hungry (rule 3 beats rule 4). |
| NP-MOOD-02 | The pet's accessible label reads "{name} is {mood, lowercase}. Press to pet." | Inspect `#pet` `aria-label`. |
| NP-MOOD-03 | Mood updates within 1 s of any change. | Feed a hungry pet: the chip leaves "Hungry" once food reaches 22+. |

## 9. Bond

Bond is a points total that never goes below 0 and only goes up through care. It grows over days of care, not minutes: no single action can be repeated quickly for free bond (petting is limited, treats cause a tummy ache, bowls must be empty to refill, other actions cost energy).

| Level | Points | Title |
| --- | --- | --- |
| 0 | 0 | New friend |
| 1 | 15 | Pal |
| 2 | 50 | Buddy |
| 3 | 120 | Best friend |
| 4 | 250 | Soulmate |
| 5 | 500 | Forever pup |

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-BOND-01 | Header shows a filled heart icon for each level and an empty heart icon for the rest (5 total), then the title. | Bond 0: 5 empty hearts, "New friend"; bond 120: 3 filled, 2 empty, "Best friend". |
| NP-BOND-02 | Bond has an accessible label: "Bond: {title}, level {n} of 5". | Inspect `#bond`. |
| NP-BOND-03 | Bond points come from: pet +1 (at most once a minute, NP-INT-PET-07), feed +1, water +1, treat +2, fetch +2, walk +3, bath +1, training attempt +1, trick learned +4 more, show off +1, clean up (button or single mess) +1. | Do each once from a known value; the save's `bond` rises by that amount. |
| NP-BOND-04 | Bond raises the chance of training success (§14). | See NP-TRAIN-03. |

## 10. Care actions

All 9 buttons are disabled while a walk is in progress (NP-ACT-WALK-03). The Clean button is also disabled when there are no messes. Each button press saves the game.

### Feed
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-FEED-01 🤖 | Fills the food bowl to 3 portions, adds 1 to "Meals served" and +1 bond. Status: "You filled {name}'s food bowl." | Press with empty bowl; check the bowl, Memories and status. |
| NP-ACT-FEED-02 🤖 | If the bowl is already full (3), nothing changes. Status: "{name}'s food bowl is already full." If awake, the pet also says "my bowl's already full!"; a sleeping pet stays quiet. | Press twice: the second press only shows the status (and the bubble, if awake). Repeat while asleep: no bubble. |
| NP-ACT-FEED-03 | If food < 75 and the pet is awake, the pet goes straight to the bowl and eats. Otherwise, if awake, it comments (bubble). | Feed at food 50: the pet walks to the food bowl and eats. |
| NP-ACT-FEED-04 | Eating: each portion takes 1.4 s and gives +28 food and +1 love. The pet stops when the bowl is empty or food ≥ 92. It runs to the bowl if food < 40 and says "FOOD!!". | Food 30 with a full bowl: it eats 3 portions (30→58→86→100, clamped). Food 70: it eats 1 portion (70→98) and stops. |

### Water
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-WATER-01 🤖 | Fills the water bowl to 3 portions, adds 1 to "Water refills" and +1 bond. Status: "You filled {name}'s water bowl." | As Feed. |
| NP-ACT-WATER-02 🤖 | If already full: no change. Status: "{name}'s water bowl is already full." If awake, the pet also says "water bowl is already full"; a sleeping pet stays quiet. | As Feed. |
| NP-ACT-WATER-03 | If water < 75 and awake, the pet drinks (each portion +35 water, +1 love, stops at bowl empty or water ≥ 92; runs and says "WATER!!" if < 40). Otherwise, if awake, it says "thanks! not thirsty yet". | As Feed. |

### Treat
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-TREAT-01 | Gives +8 food, +6 love, +3 fun, +2 bond; adds 1 to "Treats". Status: "You gave {name} a treat." The pet jumps and reacts. | Press once; check values. |
| NP-ACT-TREAT-02 | Treats are counted over a rolling 10 minutes. The 5th treat (or later) within 10 minutes causes a tummy ache instead: −10 fun, +4 food, no love or bond gain, mood "Tummy ache" for 5 minutes, and the pet says "ugh… my tummy… too many treats". | Press Treat 5 times quickly: treats 1–4 react happily, the 5th causes the ache and the mood shows "Tummy ache" for 5 min. |
| NP-ACT-TREAT-03 | Treats given more than 10 minutes ago don't count toward the limit. Treat times are saved, so reloading doesn't reset the count. | Give 4, reload, give 1 more: tummy ache. Give 4, wait 10 min, give 1: no ache. |

### Play
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-PLAY-01 | Throws the ball in a high arc with two small bounces, from the cursor's spot on the floor (or just ahead of the pet) to the far side of the room: 62–92% if the pet is on the left half, 8–38% if on the right. Status: "You threw the ball!" Clicking or tapping the ball without dragging it (or pressing Enter on it) does the same. | Press Play with the pet at x 50 or more: the ball lands between 8 and 38. |
| NP-ACT-PLAY-02 🤖 | The pet runs to where the ball lands (a flicked ball, NP-ACT-PLAY-04, may still be bouncing or rolling: the pet waits for it to stop and goes to where it stopped), picks it up, brings it back to the cursor's last spot on the floor (or the front middle of the room), drops it and begs. Pointing at the care panel keeps the last floor spot, so pressing Play still counts as "from the cursor". Then: +18 fun, −6 energy, +3 love, +2 bond, and 1 added to "Fetches". | Watch one fetch; check values and Memories. |
| NP-ACT-PLAY-03 | If asleep with energy < 50, the ball is thrown but the pet stays asleep ("zzz…"). If awake with energy < 12, it says "…too tired to chase it". No fetch credit in either case. | Set those states and press Play. |
| NP-ACT-PLAY-04 🤖 | The ball can be picked up: press on it and drag (8 px or more), and it floats under the pointer a little above the floor, kept inside the room. Status: "You picked up the ball.". Letting go while still moving quickly throws it in the direction of the flick: the speed is that of the pointer itself (even past the room's edge, where the held ball stops) over its last moment of movement, and it must be faster than 4 world units a second, with the last movement no more than a moment before letting go. A moment is 0.1 s, or up to 0.3 s on a device whose movement updates come more slowly (twice its slowest recent update), so a busy phone doesn't turn flicks into drops. The faster the flick, the farther and higher it goes (capped). It falls under gravity, bounces off the floor and off the room's edges, rolls to a stop, and the pet chases it as in NP-ACT-PLAY-02/03. Status: "You threw the ball!". Not while the pet has the ball in its mouth. If the browser cancels the gesture (for example, the system takes over a swipe), the ball is put down as in NP-ACT-PLAY-05, not thrown. | Drag the ball and flick it toward the back of the room: it flies that way, bounces, rolls, and the pet fetches it ("Fetches" +1). |
| NP-ACT-PLAY-05 🤖 | Letting go slowly, or after holding still for more than a moment (NP-ACT-PLAY-04), puts the ball down: it drops straight down where it is, with a little bounce, and stays there. The pet doesn't chase it. Status: "You put the ball down.". Where the ball is, across and in depth, is saved, so it is in the same spot after a reload. | Drag the ball, stop, let go: it lands under the pointer and the pet stays put. Reload: the ball is in the same spot. |
| NP-ACT-PLAY-06 | While you hold the ball, an awake pet that isn't eating, drinking, bathing, training or out on a walk stops what it's doing, sits up and begs, wags, says something like "ooh! ball!" and keeps turning to face the ball. A sleeping pet stays asleep. The pet doesn't fetch the ball on its own (bringBall) while you hold it. | Pick up the ball and move it around the pet. |

### Walk
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-WALK-01 | If energy < 10, the pet says "too sleepy for a walk…" and nothing else happens. | Set energy 5; press Walk. |
| NP-ACT-WALK-02 | Otherwise: status "You take {name} for a walk."; the pet says "W-WALK?!?!", runs out through the door, the banner "Out on a walk" (with the tree icon) shows for 6.5 s, then the pet comes back in through the door, sits and comments. | Watch a walk: about 12 s total. |
| NP-ACT-WALK-03 🤖 | For the whole walk all action buttons are disabled, petting and room clicks do nothing, and no autonomous behavior starts. Buttons re-enable when the walk ends, even if it ends early. | Try every button during a walk; all disabled. |
| NP-ACT-WALK-04 🤖 | When the pet comes back: potty set to 100, +25 fun, −12 energy, −8 clean, +8 love, +3 bond, 1 added to "Walks". The game saves. | Check values after the walk. |
| NP-ACT-WALK-05 | Walk wakes a sleeping pet (if energy ≥ 10). | Pet asleep with energy 50: Walk starts. |
| NP-ACT-WALK-06 🤖 | A walk counts as soon as it starts. If the tab is hidden or the page is closed or reloaded mid-walk, the results in NP-ACT-WALK-04 are applied and saved right away. A walk is never counted twice. | Start a walk, close the tab after 3 s, reopen: "Walks" +1 and potty 100. Start a walk, switch tabs for 3 s and come back: when the walk ends, "Walks" has gone up by exactly 1. |

### Bath
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-BATH-01 | Status "Bath time for {name}." The pet complains ("nooo not the bath!") or, if clean < 40, accepts ("okay… I do smell a little"). Bubbles for about 2.5 s, a shake, then "…I do feel fluffy". | Watch one bath at clean 80 and at clean 20. |
| NP-ACT-BATH-02 | Result: clean 100, −6 fun, +3 love, +1 bond, 1 added to "Baths". | Check values. |

### Train
See §14.

### Lights off / Lights on
See §13.

### Clean
| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-ACT-CLEAN-01 🤖 | Disabled when there are no messes. | Fresh pet: Clean is disabled. |
| NP-ACT-CLEAN-02 🤖 | Removes all messes, +10 clean, +1 bond. Status: "You cleaned up the room." If awake, the pet says a sheepish line. The game saves. | With messes, press Clean: messes gone; values as stated. |
| NP-ACT-CLEAN-03 | Clicking a single mess removes only that one: +6 clean, +1 bond, sparkles, status "All clean!". | With 2 messes, click one: 1 left. |

## 11. Direct interactions

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-INT-PET-01 🤖 | Tapping or clicking the pet, pressing Enter or Space on it, or stroking it (about 260 px of pointer movement over it; with touch or pen, only while pressed) counts as one pet: +6 love, +1 fun, +1 bond (see NP-INT-PET-07), 1 added to "Pets", heart particles, status "You pet {name}.". | Each input method adds exactly one pet. |
| NP-INT-PET-02 | When petted while idle, the pet wiggles, wags and says something happy. If love > 85, it uses the "I love you!!" set of lines. | Pet at love 90: one of "I love you!!", "*melts*", "best. human. ever.", "*happy wiggle*". |
| NP-INT-PET-03 | If the pet is eating, drinking, fetching, bathing or training, petting still counts but doesn't interrupt; the pet just wags faster. | Pet during eating: eating continues. |
| NP-INT-PET-04 | Over-petting: more than 9 pets within 10 s while energy < 45 makes the pet say "okay okay… that's enough pets for now" and walk away. | Set energy 30; pet 10 times quickly. |
| NP-INT-PET-05 | Petting a sleeping pet: if energy < 60 it stays asleep, mumbles, shows the zzz icon and gets +2 love (no pet count or bond). If energy ≥ 60 it wakes up: "oh! hi!! I was napping". | Test both energy levels. |
| NP-INT-PET-06 | Petting does nothing during a walk. | See NP-ACT-WALK-03. |
| NP-INT-PET-07 🤖 | Petting gives bond at most once a minute; pets in between still give love and fun and count in "Pets". | Pet 5 times quickly: "Pets" +5, bond +1. |
| NP-INT-ROOM-01 🤖 | Clicking the floor (not the pet, ball or a mess) calls the pet over: it says something like "coming!", walks to that exact spot, across and in depth (runs if energy > 50), sits and wags. Clicks on the walls or outside the floor do nothing. | Click the floor near the front-left: the pet goes there. |
| NP-INT-ROOM-02 | If love < 30, there is a 50% chance the pet ignores the call: it turns toward the spot and says "…", "*pretends not to notice*" or "hmph.". | At love 20, click 10 times (spaced out): roughly half are ignored. |
| NP-INT-ROOM-03 | 5 or more room clicks within 1.5 s startle the pet: it jumps with wide eyes and says "eep!" or similar. | Click the floor 5 times fast. |
| NP-INT-ROOM-04 🤖 | Room clicks do nothing during a walk. While the pet is asleep, a room click doesn't wake it, but shows the zzz icon over the pet and the status "{name} is asleep.". | Test both. |
| NP-INT-EYES-01 | While awake, the pet's eyes shift toward the pointer. | Move the mouse around the pet: the eyes move toward it. |
| NP-INT-EYES-02 | The pet blinks every 2.2–6.4 s when its eyes are in their normal state. | Watch for 15 s. |
| NP-INT-IDLE-01 | If the owner hasn't done anything for 60 s (no pointer movement, tap, click or key press) and the tab is visible, the pet (awake, not busy) walks to the middle and asks something like "hello? …you still there?". Only once per idle period; any of those inputs resets it. | Leave the mouse still for 60 s. On a phone, keep tapping buttons for 2 min: the pet never asks. |
| NP-INT-TAB-01 | Coming back to the tab after 20 s or more: an awake pet jumps and says something like "you came back!!"; a sleeping pet says "*ear twitch*". The game saves when the tab is hidden. Coming back after 20 minutes or more also counts as a visit (NP-MEM-07) and remembers the time apart (NP-MEM-04/05), since an installed app often resumes instead of reloading. | Switch tabs for 30 s and return. |
| NP-INT-RESIZE-01 🤖 | Resizing the window or rotating the device just redraws the room; the pet doesn't react to it. | Resize: no speech bubble. |
| NP-INT-NAME-01 🤖 | Clicking the name lets the owner rename the pet. Max 16 characters; leading and trailing spaces are trimmed; an empty name falls back to "Pixel". The new name shows everywhere right away and is saved when the field loses focus or Enter is pressed. An awake pet says "{name}? I love it!". The field shows a white box with a pink dashed border while you rename; it goes away as soon as the field loses focus (Enter, Done, a tap or click elsewhere), even with the mouse still over it. With a mouse, hovering shows the box as a hint that the name can be edited, except right after leaving the field until the pointer has moved off it; touch screens never show the hint, since there the last tapped thing stays "hovered". | Rename to "Biscuit", reload: still "Biscuit". Clear the field and leave it: "Pixel". Click the name, press Enter without moving the mouse: no box. Move off and back on: the box shows. |

## 12. Autonomous behavior, personality and memory

When nothing else is happening, the pet picks a new behavior 0.9–3.2 s after the last one ends (2.5 s after load). The choice is random, weighted by its needs and mood, then by its personality (NP-PERS-02) and life stage (NP-GROW-03). A behavior chosen in the last 3 picks has its weight cut to 35%, so the pet varies what it does.

| Behavior | When it can happen (weight) | What it does |
| --- | --- | --- |
| idle | always (3) | Sits; 50% chance (80% if Chatty) of a thought bubble: a memory, something in character, a request, or a thought matching its mood (see Personality and memory below) |
| wander | energy ≥ 15 (2 + energy/40) | Walks somewhere and sits |
| sniff | always (1) | Walks somewhere and sniffs |
| chaseTail | fun > 35 and energy > 40 (1) | Chases its tail |
| zoomies | energy ≥ 55 and mood Over the moon (2) or Happy (0.7) | Runs back and forth across the room; −3 energy, +4 fun |
| nap | energy < 35 → (35 − energy)/3; +1.5 at night if energy < 75; +8 if lights off and energy < 92 | Goes to bed and sleeps (§13) |
| eat | food in bowl and food < 75 (25 if food < 40, else 8) | Eats (NP-ACT-FEED-04) |
| drink | water in bowl and water < 75 (25 if water < 40, else 8) | Drinks |
| begFood | bowl empty and food < 40 | Begs at the empty food bowl |
| begWater | bowl empty and water < 40 | Begs at the empty water bowl |
| potty | potty < 30 | Begs at the door to go out |
| seekAttention | love < 50, or < 65 if Cuddly (1 + (limit − love)/6) | Comes to the cursor and asks for pets, or half the time for its favorite thing (NP-MEM-06) |
| bringBall | not holding the ball, you aren't holding it either, fun < 65, energy > 30 (1.8) | Fetches the ball and drops it at the cursor |
| window | always (1.2) | Looks out the window (night lines at night, §13) and sometimes barks |
| stretch | always (1.5 if energy < 50, else 0.7) | Stretches |
| showTrick | knows a trick and mood tone is great or good (0.8) | Performs a learned trick on its own |
| sulk | mood Sad, Lonely or Bored (1.5) | Sulks in the left corner |
| scratch | clean < 35 (2.5) | Scratches, hints at a bath |
| tummy | tummy ache active (4) | Complains about its tummy |
| sniffMess | messes on the floor (0.6 per mess) | Sniffs a mess and acts innocent |
| lookAtYou | always (1.2) | Looks at the owner; if love > 70, says something sweet with a heart |
| tumble | puppies only, energy ≥ 15 (1) | Runs, trips over its own paws ("*trips over own paws*"), then gets up: "I'm ok!" or similar |
| followYou | clingy after a long absence, for 10 minutes (4) | Comes to the cursor, sits facing you and says something like "don't leave again, ok?" (NP-MEM-05) |

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-AUTO-01 | The pet is never frozen: a new behavior starts within about 3.5 s of the last one ending, unless asleep (it stays in the sleep loop) or out on a walk. | Watch for 2 min: no gaps longer than about 4 s. |
| NP-AUTO-02 | Behaviors match the table's conditions (e.g. no zoomies below 55 energy, no begging at a bowl that has food). | Spot-check with states set up per row. |
| NP-AUTO-03 | Urgent needs dominate: with food < 40 and food in the bowl, the pet eats within a few behaviors. | Set food 20 and bowl 3: the pet eats within about 15 s. |
| NP-AUTO-04 | Any owner action that starts a behavior interrupts the current one cleanly: no stuck poses, and a ball the pet was carrying is dropped where it is. | Press Play during zoomies, then Bath during a fetch: animations reset correctly. |

### Personality and memory

Each pet has 2 of these 6 traits. A trait multiplies the weights of some behaviors in the table above.

| Trait (icon) | Profile text | Behavior weights | Also |
| --- | --- | --- | --- |
| Playful (ball) | Lives for games. | bringBall ×2, zoomies ×1.6, chaseTail ×1.6 | |
| Sleepy (moon) | Never says no to a nap. | nap ×1.6, stretch ×1.6 | |
| Foodie (food) | Always thinking about the next meal. | eat ×1.5, begFood ×1.5, sniff ×1.5 | |
| Cuddly (heart) | Wants to be near you. | seekAttention ×1.6, lookAtYou ×2 | Asks for pets below love 65 instead of 50 |
| Curious (search) | Has to check everything out. | sniff ×2, window ×1.8, wander ×1.3 | |
| Chatty (chat) | Always has something to say. | lookAtYou ×1.3 | Thinks out loud 80% of the time instead of 50% |

The pet also remembers what happens, as **moments**. Each moment goes in that day's diary, and some come back to the pet as thoughts for a while and as dreams for a day:

| Moment | Remembered when | Thought for | Dream (icon) | Diary sentence |
| --- | --- | --- | --- | --- |
| alone | You come back after 1 hour or more (NP-MEM-04) | 30 min | door | "I waited for you for 1 hour." / "I waited for you for {n} hours.", or from 48 hours "I waited for you for {n} days." |
| feed | Feed fills the bowl | 20 min | food | "You filled my food bowl." / "You filled my food bowl {n} times." |
| water | Water fills the bowl | | | "You gave me fresh water." / "You gave me fresh water {n} times." |
| treat | Every treat, including one that causes a tummy ache | 15 min | treat | "I got a treat!" / "I got {n} treats!" |
| tummy | A treat causes a tummy ache | | | "Too many treats. My tummy hurt." |
| fetch | A fetch counts in "Fetches" | 20 min | ball | "We played fetch!" / "We played fetch {n} times!" |
| walk | A walk counts in "Walks" | 30 min | tree | "We went for a walk!" / "We went for {n} walks!" |
| bath | A bath finishes | 15 min | bath | "I had a bath. Now I'm fluffy." |
| train | Each training session | | | "We practiced tricks." |
| learned | A trick is learned | 60 min: 'I know "{trick}" now!' | star: '\*does a little "{trick}" in its sleep\*' | 'I learned "{trick}"!' (more than one: 'I learned "Sit" and "Paw"!') |
| show | Show off (NP-TRAIN-07) | | | "I showed off my tricks." |
| pet | Each pet that counts in "Pets" | 10 min | heart | "You pet me." / "You pet me {n} times." |
| accident | Each accident, while open or away | 60 min | | "I had an accident. Sorry." / "I had {n} accidents. Sorry." |
| clean | Clean, or cleaning up a single mess | | | "You cleaned up after me." |
| grew | The pet reaches a new life stage (NP-GROW-05) | 60 min | | Young: "I grew up a little! I'm not a tiny puppy anymore." Adult: "I'm all grown up now!" Senior: "I'm a senior now. Wise and fluffy." |

When an idle pet thinks out loud, it picks the first of these that applies: unless its mood tone is bad, 40% of the time a memory (NP-MEM-02); when the tone is great or good, 30% of the time a line from one of its traits (NP-PERS-03); unless the tone is bad, 20% of the time a line about its age (NP-GROW-04); when Bored, 50% of the time a request for its favorite thing (NP-MEM-06); otherwise a thought matching its mood.

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-PERS-01 🤖 | Every pet has a personality: 2 different traits out of the 6 above, picked at random when it's adopted. They never change. A pet from before v1.8 gets its traits the first time it loads, and keeps them. | New pet: the save's `mind.traits` has 2 different traits. Delete `mind` from a save and load twice: the same 2 traits both times. |
| NP-PERS-02 🤖 | Traits multiply behavior weights as in the table, after needs and mood set them, so a trait never starts a behavior whose conditions aren't met. Two traits that touch the same behavior multiply together. A Cuddly pet asks for pets (seekAttention) below love 65 instead of 50. | Playful + Curious: bringBall ×2, sniff ×2. Foodie + Curious: sniff ×3. Sleepy + Chatty: eat ×1. |
| NP-PERS-03 🤖 | An idle pet thinks out loud 50% of the time, or 80% if Chatty. When its mood tone is great or good, 30% of those thoughts are a line from one of its two traits (e.g. Sleepy: "is it nap o'clock?", Playful: "wanna play?"). | Chatty: 80%; any other pair: 50%. A trait line always belongs to one of the pet's traits. |
| NP-MEM-01 🤖 | The pet remembers the moments in the table. Each one is counted in that day's diary (the owner's local calendar day) and kept as a recent moment. Petting is kept as a moment at most once every 10 minutes, but every pet counts in the diary. At most 12 recent moments are kept; moments and diary days older than 7 days are forgotten. | Feed: the save's `mind.moments` starts with `feed` and today's diary day has `feed: 1`. Three pets in 20 minutes: 2 moments, diary 3. 20 more moments: 12 kept. |
| NP-MEM-02 🤖 | A moment comes back as a thought (see above) while it is still within its "thought for" time: for example "that walk was the best" after a walk, 'I know "{trick}" now!' after learning a trick. After that, it no longer does. | A walk 10 minutes ago gives a thought; 35 minutes ago, none. A trick learned 40 minutes ago: 'I know "Paw" now!'. |
| NP-MEM-03 🤖 | Half of a sleeping pet's sleep-talk (NP-SLEEP-01) is a dream about a moment from the last 24 hours that has a dream: its icon floats over the pet with a line like "mmm… ball… get the ball…". With nothing to dream about, it sleep-talks as before. | Fetch, then let the pet nap: ball-icon dreams appear among the sleep-talk. A fetch over 24 hours ago gives no dream. |
| NP-MEM-04 🤖 | Time apart is remembered. Coming back after 1 hour or more (loading the page, or returning to the tab, NP-INT-TAB-01) adds an "alone" moment with the whole hours away; the diary keeps the longest that day. Accidents while the page was closed are remembered too. | Away 8 hours: today's diary reads "I waited for you for 8 hours." |
| NP-MEM-05 🤖 | After 6 hours or more apart, the pet is clingy for 10 minutes: while awake it often comes to you (followYou). When that ends is saved, so a reload doesn't reset it. | Away 8 hours: the save's `mind.clingyUntil` is 10 minutes after load, and the pet keeps coming to the cursor. |
| NP-MEM-06 🤖 | Favorite thing: whichever of fetch, walks, training (sessions and show-offs) and treats you did most over the diary's 7 days, once it reaches 3 (a tie goes to the first in that order). Pets don't count. Half the time it asks for attention, and half its bored thoughts, the pet asks for it, for example "walk? pretty please?" or "ball? pleeease?". | 2 walks: no favorite. 3 walks: "Going for walks". Then 4 fetches: "Playing fetch". |
| NP-MEM-07 🤖 | The pet learns when you visit. Each page load, and each return to the tab after 20 minutes or more, counts as a visit in that hour of the day (local time), once a day. An hour with visits on at least 3 earlier days (not today) of the last 14 is a **usual time**. Visits older than 14 days are forgotten. | Visits between 18:00 and 18:59 on 3 earlier days: 18:15 today is a usual time, 19:15 isn't. With only 2 earlier days, it isn't. |
| NP-MEM-08 🤖 | Coming back after 5 minutes or more at a usual time, an awake pet with love > 40 was waiting at the door: the greeting (NP-GREET-04) starts from the door and ends with "I knew you'd come now!" instead of "I missed you…". | Set up a usual time and 2 hours away: the pet starts at the door and says the line. |

### Growing up

The pet's life stage comes from its age (whole days since adoption):

| Stage | Age | Behavior weights | Also |
| --- | --- | --- | --- |
| Puppy | days 0–2 | zoomies ×1.5, chaseTail ×1.5, nap ×1.3, tumble (puppies only) | Potty drains 25% faster (0.40/min instead of 0.32) |
| Young | days 3–13 | zoomies ×1.3 | |
| Adult | days 14–89 | | |
| Senior | day 90 on | nap ×1.5, stretch ×1.5, zoomies ×0.4, chaseTail ×0.5 | Walks and runs at 80% speed; goes gray around the muzzle |

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-GROW-01 🤖 | The life stage follows the table, from whole days of age. It shows in the profile (NP-PROF-06); the header shows only the age (NP-UI-08). The pet never dies or stops aging; a senior stays a senior. | Ages 0, 2.9, 3, 13.9, 14, 89.9, 90 and 400 days: Puppy, Puppy, Young, Young, Adult, Adult, Senior, Senior. |
| NP-GROW-02 🤖 | The pet grows gradually, a little every day, not in jumps: from day 0 to day 14 its size goes from 72% to 100% of a grown-up's, while its ears shrink from 125% and its eyes from 120% of grown-up proportions to 100%, so a puppy has big floppy ears and big eyes. From day 90 to day 120 its muzzle turns gray. Its tap target, speech bubble and particles follow its size. A missing or broken birth time counts as day 0. | Day 0: 72%, ears 125%, eyes 120%. Day 7: 86%. Day 14 and later: 100%. Day 105: muzzle half gray; day 120: fully. Compare a new pet with one set to 30 days: clearly smaller, with bigger ears. |
| NP-GROW-03 🤖 | Life stage changes behavior as in the table: it multiplies behavior weights like personality does (NP-PERS-02), and both apply. Puppies sometimes trip over their own paws (tumble) and need the potty sooner, also while you're away. Seniors move at 80% speed. | Puppy: zoomies ×1.5, tumble on; Young: no tumble; Senior: nap ×1.5, zoomies ×0.4, speed 80%. Over 10 minutes a puppy's potty drops 4.0, an adult's 3.2. |
| NP-GROW-04 | Unless its mood is bad, 20% of an idle pet's thoughts are about its age: a puppy "everything is so BIG", a young pet "I'm getting so big!", an adult "I'm a big dog now", a senior "back in my day…" (or similar). | Set the age to each stage and watch idle thoughts. |
| NP-GROW-05 🤖 | When the pet reaches a new stage, it celebrates once, at the first gap between behaviors while it's awake and not out on a walk: it jumps with sparkles and says "look how big I'm getting!" (Young), "I'm all grown up now!" (Adult) or "I'm a wise old pup now" (Senior); the status reads "{name} grew up! {name} is a young pup now." ("an adult", "a senior"); the moment goes in the diary. A pet that went through more than one stage while you were away celebrates only the stage it's in now. Pets from before v1.9 start in the stage their age gives them, with no celebration. | Save at stage "puppy" with `born` 5 days back: the celebration, status and diary line for Young, and "Young · 5 days old". Delete `stage` from a 30-day-old save: "Adult", no celebration. |

## 13. Sleep, lights and time of day

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-SLEEP-01 | Napping: the pet walks to the bed (saying "*yawn*" or similar), lies down with closed eyes and shows the zzz icon every 2.6 s, with a 12% chance each time of a sleep-talk line (half of them dreams, NP-MEM-03). Mood becomes "Sleeping". | Set energy 10: the pet goes to bed soon. |
| NP-SLEEP-02 | The pet wakes on its own when energy reaches 96 and the lights are on, with "*big stretch* good nap!". | Set energy 95 while asleep with lights on: wakes within a few seconds. |
| NP-SLEEP-03 | With the lights off, the pet does not wake on its own. | Lights off, energy 100: still asleep after 1 min. |
| NP-SLEEP-04 | Treat, Play (when energy ≥ 50), Walk, Bath, Train and petting (when energy ≥ 60) wake a sleeping pet. Feed, Water, Clean and room clicks do not. | Check each while asleep. |
| NP-LIGHT-01 | Lights off: the room darkens, the button becomes "Lights on" with the bulb icon, status "Lights out. Goodnight!". If energy < 85 the pet goes to sleep; otherwise it says "but I'm not sleepy!" (and becomes very likely to nap once energy drops below 92). The setting is saved. | Press at energy 50 and at 90. Reload: still dark. |
| NP-LIGHT-02 | Lights on: room lightens, button becomes "Lights off" with the moon icon, status "Lights on.". If the pet is asleep with energy ≥ 60 it wakes ("*blinks* is it morning?"); otherwise it stays asleep ("*squints*… zzz"). | Test both energy levels. |
| NP-LIGHT-03 🤖 | If the owner wakes the pet (NP-SLEEP-04) while the lights are off, the lights come back on, and the status adds "{name} is awake, so the lights are back on." after the action's own message. The setting is saved. | Lights off, pet asleep: press Treat. The room lightens, the button reads "Lights off", and the status mentions the lights. |
| NP-TIME-01 🤖 | There is one definition of time of day, from the owner's local clock: dawn 06:00–07:59, day 08:00–17:59, dusk 18:00–19:59, night 20:00–05:59. The window sky and lighting show it (NP-3D-03) Everything else that depends on night (NP-TIME-02) uses the same hours. | Fake the clock to 07:00, 12:00, 19:00, 21:00, 03:00: the sky matches (`#stage` `data-sky` reads dawn, day, dusk, night, night). |
| NP-TIME-02 | At night the pet is sleepier (nap weight +1.5 when energy < 75) and its window lines are night-themed. On load at night, if energy < 60 and awake, it says "*yawn* it's late…" after 6 s. | Fake the clock to 23:00 with energy 50. |

## 14. Tricks and training

Tricks are learned in this fixed order: Sit, Paw, Spin, High five, Roll over, Play dead.

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-TRAIN-01 | If energy < 12, the pet says "too tired to learn…" and nothing else happens. | Set energy 10; press Train. |
| NP-TRAIN-02 | Otherwise, while a trick is left to learn, each press is one training session ("Training sessions" +1) on the next unlearned trick. Status: "You ask {name} to {trick}." The pet walks to the middle, faces the owner, sits and tilts its head. Every attempt costs −4 energy and gives +4 fun, +1 bond. | Press Train; check values. |
| NP-TRAIN-03 | Success chance = 30% + 8% per bond level + mood bonus (Over the moon +15%, Happy/Content +8%, ok-tone moods 0, bad-tone moods −15%), kept between 15% and 90%. | New friend + Happy = 38%; Forever pup + Over the moon = 85%. Verify statistically over 50+ tries or by stubbing `Math.random`. |
| NP-TRAIN-04 | On failure the pet does something else and the status says "Not quite. Keep practicing {trick}!". Progress doesn't change. | Stub a failure. |
| NP-TRAIN-05 🤖 | On success the pet performs the trick and progress goes up 34% (capped at 100). Below 100: status "Good job! {trick}: {n}% learned.". 3 successes learn a trick. | 34% → 68% → learned. |
| NP-TRAIN-06 🤖 | When a trick is learned: +4 bond and +4 love extra, the pet says 'I learned "{trick}"!!' with confetti, status "{name} learned {trick}!", and the trick shows the check icon and "learned" in the profile. The game saves. | Learn Sit. |
| NP-TRAIN-07 🤖 | Once all 6 tricks are learned, the button reads "Show off". Pressing it makes the pet perform a random learned trick ("{trick}? easy!"), +4 fun, +2 love, −2 energy, +1 bond, status "{name} shows off: {trick}!". This adds 1 to "Tricks shown off", not to "Training sessions". | Set all learned; press it. |
| NP-TRAIN-08 | A happy pet (great or good tone) that knows at least one trick sometimes shows one off on its own ("look! I can {trick}!"). | Set 1 trick learned and mood Happy; watch for a few minutes. |

## 15. Accidents and messes

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-MESS-01 | When potty reaches 0: potty resets to 75, −12 clean, −5 love, "Accidents" +1, and a mess appears on the floor (NP-MESS-05). At most 4 messes are on the floor at once (further accidents still count but add no mess). | Set potty 0.5 and wait: a mess appears and the values change. |
| NP-MESS-02 | While the page is open, an accident shows status "Uh oh, {name} had an accident. Take them on walks!" and the pet sulks: "oops… I couldn't hold it" (unless out on a walk). | Same setup; check status and bubble. |
| NP-MESS-03 | Messes are saved and survive reloads. | Reload with messes: still there. |
| NP-MESS-04 | Each mess is a button labeled "Clean up this mess" (§10 NP-ACT-CLEAN-03). | Inspect. |
| NP-MESS-05 🤖 | Messes land on open floor between the bed and the bowls (22%–58%), at least 9% apart, so they never cover each other or a bowl. They use one of 4 spots, picked at random with a little jitter. | Get 4 accidents: 4 separate messes, all left of the food bowl. |

## 16. Persistence and time away

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-SAVE-01 | Everything about the pet is saved under `netpet:v1`: name, color, birth time, needs, bond, stats, trick progress, learned tricks, asleep, lights, bowl portions, messes, recent treat times, tummy-ache end time, where the ball is (across and in depth; while it is moving, where it will stop), the last-seen time, the last life stage it celebrated (`stage`), and its mind (`mind`): traits, recent moments, diary days, visit hours and when clinginess ends. | Inspect the saved JSON after playing. |
| NP-SAVE-02 | The game saves every 5 s, on every button press, when the tab is hidden, and when the page is closed or reloaded. | Change a need, close within 5 s, reopen: the change is kept. |
| NP-SAVE-03 | A missing save starts a new pet named "Pixel" (peach) with the starting values in §7, empty bowls, no messes and bond 0. | Clear storage and load. |
| NP-SAVE-04 🤖 | A save that can't be read (bad JSON) is treated as missing: a fresh pet loads with no errors. Missing fields in an older save are filled with defaults. | Set the save to `{bad json`; load. Delete `stats` from a save; load: stats are 0. |
| NP-AWAY-01 🤖 | Time away is simulated on load, minute by minute, up to 3 days. Further time is ignored. | 10 days away gives the same result as 3. |
| NP-AWAY-02 🤖 | While away, needs drain at **half** the normal rate (sleeping still slows it further). | 1 h away awake: hunger about −10.5. |
| NP-AWAY-03 🤖 | While away, the pet eats from its bowl when food < 50 (+28 per portion) and drinks when water < 50 (+35 per portion), as long as it's awake and the bowls have portions. | Leave full bowls with food 60: after a long absence, the bowl has emptied and food is higher than without the bowl. |
| NP-AWAY-04 🤖 | While away, the pet falls asleep when energy < 20 and wakes at 96 (unless the lights are off). | Leave at energy 25 for 12 h: it slept at some point; energy is not 0. |
| NP-AWAY-05 🤖 | While away, accidents happen as in §15. | Leave at potty 10 for 36 h: messes are on the floor. |
| NP-AWAY-06 | The pet never dies, leaves, or becomes unusable however long the absence. | After 3+ days, all buttons work and needs recover with care. |
| NP-GREET-01 🤖 | First ever visit: status "Meet your new Net Pet! Tap them to pet them, and use the buttons below to take care of them." The pet jumps and says "hi!! I'm {name}!", then "tap me for pets!". | Clear storage; load. |
| NP-GREET-02 | Returning after less than 5 minutes: no greeting. | Reload right away: status stays empty. |
| NP-GREET-03 🤖 | Returning after 5 minutes or more: status "{name} was home alone for {duration}." with " There was an accident while you were out." appended if any happened. Duration reads "N minutes" (under 1 h), "N hours" or "N hours Mm" (under 48 h), else "N days". | 2 h → "2 hours"; 90 min → "1 hour 30m"; 36 h with an accident → "36 hours. There was an accident…"; 10 days → "10 days". |
| NP-GREET-04 | If awake and love > 40, the pet says "YOU'RE BACK!!!", runs around with hearts, then "I missed you SO much" (away > 1 h) or "I missed you!" (at a usual time, "I knew you'd come now!", NP-MEM-08). If love ≤ 40 it sulks: "…oh. you're back." then "…I missed you though.". If asleep, no animation. | Test each. |
| NP-GREET-05 🤖 | After that happy greeting, if you were away 1 hour or more, the pet tells you one thing about its time alone, the first that applies: an accident, "I had an accident… sorry"; it ate from its bowl, "I ate from my bowl while you were gone!"; it drank, "I drank from my water bowl!"; it slept, "I had a big nap!". Otherwise it says nothing more. | Away 2 hours with food 45 and a full bowl: "I ate from my bowl while you were gone!". |

## 17. Pet profile

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-PROF-01 🤖 | Fur color: 6 swatches (peach, mint, lavender, butter, sky, bubblegum), with room around them so no swatch or its ring is cut off at the sheet's sides. Choosing one recolors the pet right away, marks that swatch as selected (`aria-pressed="true"`), saves, and the pet says something like "ooh, fancy!". | Pick mint; reload: still mint. At 390×844 no swatch, with its 3 px ring, is cut off by the sheet. |
| NP-PROF-02 | Tricks list: all 6 tricks in order, each showing the check icon and "learned", or the cap icon and its progress %. | Matches the save's progress. |
| NP-PROF-03 🤖 | Memories list: Meals served, Water refills, Treats, Pets, Fetches, Walks, Baths, Training sessions, Tricks shown off, Accidents, each with its count. Saves from before v1.1 start the new counts at 0. | Counts match the actions taken. |
| NP-PROF-04 | "Adopt a new pet…" asks for confirmation ("Say goodbye to {name} and adopt a brand new pet? This can't be undone."). Cancel keeps everything. OK deletes the save and reloads into a brand-new pet with the first-visit greeting; the old pet is not re-saved on the way out. | Test Cancel and OK. |
| NP-PROF-05 🤖 | Diary: the last 3 days with entries in the past 7, newest first. Each is labeled "Today", "Yesterday" or the weekday ("Monday"), followed by one paragraph of that day's diary sentences, in the order of the moments table (NP-MEM-01). With no entries yet: "Nothing yet. Let's make some memories!". | Feed: "Today" reads "You filled my food bowl.". Moments today and 1, 2 and 3 days ago: Today, Yesterday and the weekday of 2 days ago are shown. |
| NP-PROF-06 🤖 | Personality: the pet's 2 traits, each with its icon, name and profile text; then "Favorite thing" (NP-MEM-06; "Still deciding" until there is one), "Life stage" (the stage and how long until the next, "Puppy · Young in 3 days", or just "Senior") and "Expects you" ("Around 6 pm" or "Around 8 am and 6 pm" from the usual times, NP-MEM-07; "Still learning your routine" until there are any). | Fresh pet: its two traits, "Still deciding", "Puppy · Young in 3 days", "Still learning your routine". |

## 18. Accessibility

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-A11Y-01 | Every control can be reached and used by keyboard: the pet (Tab, Enter/Space), name field, ball, messes, action buttons, the care sheet's grabber and Care / Profile switch (←/→, NP-UI-15), profile rows, sheets (Done, Escape), swatches, Adopt. | Play a full session without a mouse. |
| NP-A11Y-02 | Status line and mood are live regions, so screen readers announce changes. | `#status` has `role="status"`; both have `aria-live="polite"`. |
| NP-A11Y-03 | Each need bar is a progress bar with a label, min 0, max 100 and the current value. | Inspect the bars. |
| NP-A11Y-04 | Decorative elements (room furniture, particles, icons) are hidden from screen readers. | Accessibility tree shows only meaningful items. |
| NP-A11Y-05 | With "reduce motion" on, the pet doesn't breathe, bob, wiggle or flop its ears, the tail doesn't wag, jumps are small, a thrown, flicked or dropped ball flies straight and fast with no bounces or rolling, a held ball doesn't bob, particles fade faster, sheets fade in and out instead of sliding (NP-UI-14), and the care sheet jumps between its heights (NP-UI-15). Walking still moves the legs so you can see it's moving. | Emulate `prefers-reduced-motion: reduce`. |
| NP-A11Y-06 | Buttons that can't be used are actually disabled (not just styled). | Clean with no messes, any button during a walk. |

## 19. Deployment

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-DEP-01 | Every push to `main` (or a manual run) publishes the repo root to GitHub Pages via `.github/workflows/pages.yml`, once the full QA passes (NP-DEP-04). Pages must be set to "GitHub Actions" as the source in repo settings. | After a push to `main`, the Actions run succeeds and the Pages URL serves the new version. |
| NP-DEP-02 | The app works when served from a sub-path (`https://{user}.github.io/{repo}/`). All asset paths are relative. | Load the Pages URL; no 404s. |
| NP-DEP-03 | Every push and pull request runs the fast checks (`tests/fast.mjs`, `.github/workflows/test.yml`), and every pull request also runs the full QA, fast checks and browser suite (`.github/workflows/full-qa.yml`). A failure shows as a red check on the commit or pull request. | Push a commit: the "Fast checks" check runs and reports its result in under a minute. Open a pull request: "Full QA" runs too. |
| NP-DEP-04 | A push to `main` runs the full QA first, and publishes only if it passes. If it fails, the site keeps the previous version. | Push to `main`: the deploy job waits for the QA job; when QA fails, the deploy is skipped. |

## 20. Future ideas

Not requirements. Ideas to consider; when one is picked up, write its requirements in the right section and remove it from here.

- Sound: soft barks, eating crunches, a lullaby with the lights off (respecting the device's mute and a setting to turn it off).
- Reminders: an optional notification when the pet is hungry or needs a walk, for the installed app.
- More rooms or furniture to unlock as the bond grows, and decorating the room.
- Seasons and weather in the window; holiday decorations.
- Several pets, or visiting a friend's pet.
- Moving a pet between devices (export and import of the save).
- Favorite spot: the pet learns where you call it most and hangs out there.

## 21. QA guide

### Automated suite
There are two suites. Both print PASS or FAIL for each requirement ID they cover.
- **Fast checks**, `tests/fast.mjs` (`npm run test:fast`): the app's own logic (needs, time away, messes, personality, memories, growing up) run straight in Node, plus the checks on the docs, the offline cache and the 🤖 markers. No browser and nothing to install; it takes about a second. On GitHub it runs for every push and pull request (NP-DEP-03).
- **Browser suite**, `tests/qa.cjs` (`npm run test:browser`): serves the app and drives it in headless Chromium with Playwright, in real time, so it takes a few minutes. First-time setup: `npm install && npx playwright install chromium`.

`npm test` runs both: run it before you merge. On GitHub, both run for every pull request, and for every push to `main` before it's deployed (NP-DEP-04). Put a check in the fast suite when it needs no page.

Requirements they check are marked 🤖. The fast checks also make sure those markers match what the two suites actually test (NP-QA-01), so the markers can't drift. Everything else, including how the 3D scene looks (NP-3D-02/03/06/07), is checked by hand. Reference screenshots of each scene are in `docs/media/`. When you add or change a requirement, add or update its check.

| ID | Requirement | Acceptance |
| --- | --- | --- |
| NP-QA-01 🤖 | The 🤖 markers in this spec match exactly the requirement IDs the two automated suites check. | `npm run test:fast` fails if a marked ID isn't tested or a tested ID isn't marked. |
| NP-QA-02 🤖 | Every script in `js/` is listed in the README's file table and this spec's code map, and every script and icon is in the offline cache list in `sw.js` (which lists only files that exist). | `npm run test:fast` fails if a file is added, renamed or removed without updating them. |

### Setting up states
Most checks need a specific state. Edit the save from the browser console **on a different page of the same site** (for example `/README.md`), then open `/`. Editing on the app page itself doesn't work: the app saves on reload and overwrites your edit.

```js
// Run on http://localhost:8000/README.md, then open http://localhost:8000/
const s = JSON.parse(localStorage.getItem("netpet:v1"));
s.needs.hunger = 20;            // any need, 0–100
s.lastSeen -= 36 * 3600e3;      // pretend you were away 36 hours
s.bond = 120;                   // Best friend
s.learned = ["sit","paw","spin","highfive","roll","dead"];
s.born = Date.now() - 20 * 864e5; // 20 days old: an adult (3 days: young, 90: senior)
s.stage = "young";              // the last stage it celebrated: it celebrates "adult" on load
s.mind.traits = ["chatty", "cuddly"]; // any 2 of playful, sleepy, foodie, cuddly, curious, chatty
s.mind.visits = { [new Date().getHours()]: ["2026-12-11", "2026-12-12", "2026-12-13"] }; // a usual time: use 3 earlier days
localStorage.setItem("netpet:v1", JSON.stringify(s));
```

To fake the time of day, use the browser's sensor or clock override (Chrome DevTools has none built in; Playwright's `page.clock` works). To force a training result, stub `Math.random` in the console.

### Smoke test (every change, about 10 minutes)
Run `npm test` first. Then, by hand, at desktop (1280×800), phone portrait (390×844, with touch) and phone landscape (844×390) with the console open. Pass = all steps behave as stated and the console has no errors or warnings.

1. Clear storage and load: first-visit greeting (NP-GREET-01), layout complete (NP-UI-01 to 07). On the phone size: the nav bar, the room and the care sheet at peek fit one screen; pull the sheet up and down by finger, tap the grabber, switch to Profile and back, and tap the room to lower it (NP-UI-15).
2. Press each of Feed, Water, Treat, Play: NP-ACT-FEED-01/03, WATER-01, TREAT-01, PLAY-01/02. Pick up the ball and put it down, then flick it (with a finger on the phone sizes): NP-ACT-PLAY-04 to 06.
3. Walk: buttons lock for the walk and unlock after (NP-ACT-WALK-02 to 04).
4. Bath, then Train 3 times: NP-ACT-BATH-02, NP-TRAIN-02.
5. Lights off, then on: NP-LIGHT-01/02.
6. Tap the pet, stroke it, press Enter on it: NP-INT-PET-01.
7. Click the floor: NP-INT-ROOM-01.
8. Rename, change color (Profile → Fur color sheet), reload: both kept (NP-INT-NAME-01, NP-PROF-01).
9. Set 36 h away with potty 5 (see above), load: greeting with accident, messes on floor; Clean removes them (NP-GREET-03, NP-AWAY-05, NP-ACT-CLEAN-02). The pet tells you about the accident and stays close to you for a while (NP-GREET-05, NP-MEM-05).
10. Open the Pet profile (the Profile tab on a phone) and each of its sheets; close them with Done, a tap outside and, on the phone, a swipe down (NP-UI-06, NP-UI-14). Two traits, "Favorite thing" and "Expects you", and the diary has today's events from steps 2–9 (NP-PROF-05/06). Set up a usual time (see above) and 2 h away: the pet greets you from the door with "I knew you'd come now!" (NP-MEM-08).
11. Set `born` back 20 days and `stage` to "young" (see above), load: the pet is bigger than a new puppy, celebrates growing up, the header reads "20 days old", and the profile's life stage reads "Adult" (NP-GROW-01/02/05). Every icon is from the app's own set, with no emoji anywhere (NP-UI-12).
12. Set the save to bad JSON and load: fresh pet, no errors (NP-SAVE-04).
13. No horizontal scrolling (NP-PLAT-04); on the phone portrait size and in landscape the page doesn't scroll, and the care sheet at full height or the care panel scrolls on its own (NP-PWA-08).
14. Look at the room: everything in NP-3D-01 is there, shaded, with soft shadows; the pet faces you when idle and walks around the floor (NP-3D-06).
15. Install (Chrome or Edge) or Add to Home Screen (iPhone, using the steps behind Install, NP-PWA-09): opens full screen with the pet icon (NP-PWA-05/07). Turn on airplane mode and reopen: it still works (NP-PWA-04).
16. Compare with the reference screenshots in `docs/media/` for anything that looks off.

### Full regression (before each release)
Walk every requirement ID in this document and record pass/fail with the date, browser and commit. Requirements marked "statistically" or that depend on random choices pass if the behavior shows up within a reasonable number of tries or with `Math.random` stubbed.

### Where things live in the code

| Area | Files |
| --- | --- |
| Needs, moods, bond, tricks, decay (§7–§9, §14, §15) | `js/needs.js` |
| Saving, loading, time away (§16) | `js/state.js` |
| Autonomous behavior, sleep, time of day (§12, §13) | `js/brain.js` |
| Personality, memories, dreams, favorite thing, routine, diary (§12 Personality and memory, NP-PROF-05/06) | `js/mind.js` |
| Life stages, growing up (§12 Growing up) | `js/growth.js` |
| The icon set and the pet's mood faces (NP-UI-12) | `js/icons.js` |
| Care actions, interactions, greetings, rendering of panels (§4, §10, §11, §17) | `js/main.js` |
| 3D room, lighting, camera (§5) | `js/room3d.js` |
| 3D pet, poses, ball, messes, overlays, speech, particles (§5) | `js/pet-view.js` |
| The care sheet and its Care / Profile switch, and the profile's sheets (NP-UI-14/15) | `js/nav.js` |
| Installable app (§6) | `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `icons/` |
| Layout and styles (§4, §6) | `index.html`, `style.css` |
| Deployment and CI (§19) | `.github/workflows/` |
| Automated QA (§21) | `tests/fast.mjs` (logic, docs, markers), `tests/qa.cjs` (in the browser) |

When you add, rename or remove a file the app needs, update the `SHELL` list in `sw.js` and bump its `VERSION`, so installed copies pick up the change (NP-PWA-03/04).

## 22. Change log

**v1.14**: the name field lets go.
- Fixed: the name field's editing box sometimes stayed after you finished renaming: with the mouse still over the field, and on phones, where the last tapped thing stays "hovered". It now goes away when the field loses focus, and the hover hint is for mice only (NP-INT-NAME-01).

**v1.13**: the room stays in view.
- Changed: the care sheet has no bottom padding on phones, so the content it cuts off at peek or half runs right to the bottom edge. The 8 px left in v1.12 still showed as a thin strip under the cut-off profile list (NP-UI-15).
- Changed: tapping a care action lowers the care sheet to peek, so you see the pet do it (NP-UI-15).
- Changed: nothing is dimmed behind a sheet for now; the app behind it still can't be used, and a tap there still closes it. On phones the sheet has a shadow along its top instead (NP-UI-14).

**v1.12**: fixes from trying v1.11 on an iPhone.
- Changed: the care sheet's content runs down to 8 px from the bottom edge on every phone. Before, it kept 20 px clear for the home indicator, which looked like an empty strip (NP-UI-15, NP-PWA-08).
- Changed: a sheet opened by a tap starts with focus on the sheet itself, not on Done. On iPhones the focus ring showed as a square outline around Done. From the keyboard, focus still starts on Done, now with a rounded ring (NP-UI-14).
- Fixed: the Fur color swatches were cut off at the sheet's left and right edges; they now have room for their rings (NP-PROF-01, now checked automatically).

**v1.11**: on a phone, the room gets the screen.
- Changed: the care panel is a sheet you pull up from the bottom edge, like Apple Maps, with three heights: a peek with the first row of buttons, half with all of them, and full with the needs too. The room fills the rest of the screen, so it's much bigger on a phone (new NP-UI-15, NP-3D-02).
- Removed: the tab bar (NP-UI-13). Care and Profile are now a switch at the top of the sheet. The tab bar took height the room needed, and left an empty band over the home indicator; the sheet reaches the bottom edge and keeps only 20 px of a Face ID iPhone's 34 px home-indicator area clear.
- Changed: the mood is plain text under the age in the header, not a button-like chip (NP-UI-01, NP-A11Y-02). The header shows the age without the life stage, which is in the profile (NP-UI-08, NP-GROW-01).
- Changed: on phones the status line floats over the top of the room (NP-UI-05).
- Changed to fit: the glossary, NP-PLAT-04, NP-PWA-08/10, NP-A11Y-01/05, and smoke steps 1, 11 and 13.

**v1.10**: on a phone, Net Pet looks and moves like an iOS app.
- Added: on portrait phones, the app is one screen that never scrolls: a nav bar, the room, the status line and a tab bar with two tabs, Care (the action buttons, then the needs) and Profile. Before, it was a long page, and the buttons were below the room, off screen (NP-UI-13, NP-PWA-08).
- Changed: the pet profile is a grouped list like iOS settings instead of a collapsible section, and Diary, Tricks, Memories and Fur color open in sheets that slide up and can be swiped away (NP-UI-06, new NP-UI-14). The rows show how many tricks are learned and the fur color. Wide screens get the same list and sheets, but no tab bar.
- Changed: the status line sits right under the room on every screen, so it's seen from either tab (NP-UI-05). On phones, the header drops the brand line and the Install / Full screen button shows only its icon (NP-UI-01). The "Add to Home Screen" help is a sheet too (NP-PWA-09).
- Changed to fit: the glossary, NP-UI-07/12, NP-PLAT-04, NP-PWA-10 (44 px targets now cover the tabs, rows, Done and swatches), NP-A11Y-01 (tabs and sheets by keyboard), NP-A11Y-05 (sheets fade with reduced motion), and smoke steps 1, 8, 10 and 13.

**v1.9.1**: faster checks on GitHub, and the deploy waits for QA. No app behavior changed.
- Changed: the automated QA is split in two. The app's logic, the docs checks and the marker check moved to a new fast suite that runs in Node without a browser in about a second (`tests/fast.mjs`); it runs on every push and pull request. The full browser suite now runs on pull requests and before each deploy, not on every push (NP-DEP-03, §21).
- Changed: a push to `main` is published only after the full QA passes. Before, the deploy ran alongside QA, so a failing change went live anyway (NP-DEP-01, new NP-DEP-04).
- Added: automated checks for time away: the 3-day limit, half-speed needs, eating and drinking from the bowls, and sleeping (NP-AWAY-01 to 04).
- Fixed: §21 said the suite takes under a minute; the browser suite takes a few minutes.

**v1.9**: the pet grows up, and Net Pet has its own icons.
- Added: life stages. A pet starts as a puppy and grows into a young pet, an adult and, after 90 days, a senior. It grows a little every day, with puppy-sized ears and eyes at first and a gray muzzle when it's old. Each stage behaves its age: puppies get the zoomies, nap more, trip over their paws and need the potty sooner; seniors slow down and nap more. Reaching a new stage is celebrated and goes in the diary (§12 Growing up, NP-GROW-01 to 05). The header and profile show the stage (NP-UI-08, NP-PROF-06).
- Changed: every emoji in the app is replaced by Net Pet's own icon set, drawn in one style; the mood chip shows the pet's own face with an expression for each mood (NP-UI-12). Speech-bubble lines no longer contain emoji. Updated for it: NP-UI-01, NP-PWA-06/09, the needs and mood tables, NP-BOND-01, NP-ACT-TREAT-02, NP-ACT-WALK-02, NP-ACT-BATH-01, NP-INT-PET-05, NP-INT-ROOM-04, the trait and moment tables, NP-MEM-03/06, NP-SLEEP-01, NP-LIGHT-01/02/03, NP-TRAIN-06, NP-MESS-01/02, NP-GREET-01/05, NP-PROF-02, NP-A11Y-04.
- Moved from §20: "Growing up".

**v1.8**: the pet has an inner life, so it feels like a someone and not a set of meters.
- Added: a personality. Each pet has 2 of 6 traits (Playful, Sleepy, Foodie, Cuddly, Curious, Chatty) that change what it likes to do and what it says (NP-PERS-01 to 03). Pets from earlier versions get theirs on their next load.
- Added: memories. The pet remembers what you do together and what happened while you were apart. Fresh memories come up in its thoughts, the last day's come back as dreams, and each day goes in a diary in the pet profile (NP-MEM-01 to 04, NP-PROF-05).
- Added: after 6 hours apart the pet sticks close to you for 10 minutes (NP-MEM-05). It learns its favorite thing to do with you and asks for it (NP-MEM-06). It learns when you usually visit, and at those times it waits at the door (NP-MEM-07/08). The profile shows its personality, favorite thing and when it expects you (NP-PROF-06).
- Added: after a long absence, the pet tells you one thing that happened while you were gone (NP-GREET-05).
- Fixed: a tab opened in the background greeted you with "you came back!!" the first time you looked at it, as if you'd been away since 1970 (NP-INT-TAB-01). It now only reacts after the tab was really hidden.
- Changed to fit: the behavior weights (§12 intro, idle, seekAttention, new followYou), sleep-talk (NP-SLEEP-01), the happy greeting (NP-GREET-04), coming back to the tab (NP-INT-TAB-01), the profile's contents (NP-UI-06) and what's saved (NP-SAVE-01).

**v1.7**: pick up and throw the ball.
- Added: press on the ball and drag to pick it up; flick to throw it, with real bounces and rolling; let go slowly to put it down where it is (NP-ACT-PLAY-04/05). The pet watches and begs while you hold it (NP-ACT-PLAY-06), and waits for a flicked ball to stop before grabbing it (NP-ACT-PLAY-02).
- Review fixes before release: a flick toward a nearby wall, or a fast flick on a slow phone, used to just drop the ball; it now throws (NP-ACT-PLAY-04). A gesture the system cancels puts the ball down instead of throwing it. On a busy device whose movement updates come slowly, the flick and pause timings stretch to match (up to 0.3 s), after QA on GitHub's slower machines read flicks as drops. A press right on the ball now reaches it even when the pet's tap target overlaps it, as it often does after a fetch (NP-3D-04).
- Added: a "Definition of done" to `CLAUDE.md` and to "How to use this spec": every change gets a code review, a spec review and a QA pass before it's committed.
- Fixed: an update could take an extra launch to arrive, because the service worker's background refresh could be answered by the browser's HTTP cache (GitHub Pages allows 10 minutes). It now always checks with the server (NP-PWA-03).
- Fixed: only how far across the room the ball was got saved, not its depth, so after a reload it jumped to a different spot. Now both are saved (NP-SAVE-01, NP-ACT-PLAY-05).

**v1.6**: docs are part of every change. Added the rule to "How to use this spec" and a full checklist to `CLAUDE.md`, plus NP-QA-02, which fails the suite if the README, the code map or the offline cache list falls behind the files. Fixed a stale README line that still said the pet reacts to resizing (removed in v1.4).

**v1.5**: mobile and iOS.
- Added: iPhone and iPad users get an "📲 Install" button with Add to Home Screen steps (NP-PWA-09, NP-PWA-06). Installing matters most on iOS: it removes Safari's bars, and iOS doesn't clear a Home Screen app's data after a week unused.
- Fixed: stroking the pet with a finger did nothing on phones; the page took the gesture as a scroll. Now it pets the pet (NP-PWA-10).
- Changed: the iOS status bar uses the "default" style, because the clock and battery were white on the cream header and hard to read (NP-PWA-05).
- Added: touch targets of at least 44 px (the profile toggle was 28 px), a "Done" key and word capitals on the name keyboard, no long-press menus or text selection in a browser tab either (NP-PWA-07), and a request to keep the save when storage is low (NP-PWA-10).

**v1.4**: checked every requirement for things the product shouldn't do, and fixed the app to match.
- Removed: the pet no longer says "whoa! the room moved!" on resize (NP-INT-RESIZE-01). On phones it fired on every rotation and address-bar change.
- Changed: petting gives bond at most once a minute (new NP-INT-PET-07, NP-BOND-03). Before, tapping quickly could take a new pet to "Forever pup" in minutes, which undercut bond growing over days.
- Fixed: on touch screens the pet asked "you still there?" while you were tapping buttons, because only pointer movement counted as activity. Taps, clicks and key presses now count too (NP-INT-IDLE-01).
- Added: an explicit privacy requirement, with no analytics, tracking or third-party requests (NP-PLAT-08 and non-goals).
- Moved developer notes out of the requirements: the `sw.js` version bump is now in §21, and `data-sky` only appears in the NP-TIME-01 test. NP-DEP-03 no longer claims merges are blocked, since nothing enforces it. NP-SAVE-01 now says the ball's last throw is saved, which is what actually happens.

**v1.3**: the spec itself was tidied: sections renumbered (no more 4a/4b), a "How to use this spec" guide, more glossary terms, 🤖 markers for automated checks kept in sync by the suite (NP-QA-01), a future-ideas list (§20), a code map, and wording brought up to date with the 3D room (NP-UI-01/05, NP-3D-02, NP-ACT-FEED-03, NP-ACT-PLAY-02, NP-ACT-WALK-02, NP-AUTO-04). No app behavior changed.

**v1.2**: the room and pet are now 3D, in an isometric cut-away view (§5, NP-3D-01 to 08), and Net Pet is an installable, full-screen, offline-capable app (§6, NP-PWA-01 to 08). Updated for it: NP-PLAT-01/02, NP-UI-02/10/11, NP-ACT-PLAY-01, NP-INT-ROOM-01, NP-INT-EYES-01, NP-TIME-01, NP-A11Y-05. Also fixed: "Show off" and the pet's own trick display sometimes failed to pick a trick and froze the pet (NP-TRAIN-07, now tested).

**v1.1**: the gaps found while writing v1 are now requirements, and the app meets them.

| Was | Now |
| --- | --- |
| Two definitions of night (sky from 20:00, sleepiness from 22:00) | One definition, 20:00–05:59 (NP-TIME-01/02) |
| Treat, Bath, Train or Walk woke the pet but left the lights off | Waking the pet turns the lights on (NP-LIGHT-03) |
| Filling the water bowl wasn't counted | "Water refills" (NP-ACT-WATER-01, NP-PROF-03) |
| "Show off" counted as a training session | Counted as "Tricks shown off" (NP-TRAIN-07) |
| Messes could overlap each other and the food bowl | Fixed spots on open floor, 9%+ apart (NP-MESS-05) |
| A sleeping pet talked about a full bowl | Status line only while asleep (NP-ACT-FEED-02, NP-ACT-WATER-02) |
| Clicking the room while the pet slept did nothing | 💤 and "{name} is asleep." (NP-INT-ROOM-04) |
| Closing the page mid-walk lost the walk | The walk counts (NP-ACT-WALK-06) |
| No automated tests | `npm test`, run on every push and pull request (§21, NP-DEP-03) |

**v1**: first spec, describing the app as built.
