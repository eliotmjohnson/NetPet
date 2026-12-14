# Net Pet

A tiny 3D pet that lives in the browser, built as an installable, offline-capable web app. Plain HTML, CSS and JavaScript modules, no build step.

## Start here: SPEC.md

`SPEC.md` is the source of truth for what the app does: every requirement, with an ID (`NP-…`) and a pass/fail acceptance check. Read it before changing behavior, and use its "Where things live in the code" table (§21) to find the right files.

When you change behavior:
- Update the matching requirement in `SPEC.md` in the same commit, and add a line to its change log.
- Add or update the check: in `tests/fast.mjs` if it needs no page (the app's logic, the docs), otherwise in `tests/qa.cjs`. Keep the spec's 🤖 markers in sync (the fast checks fail if they drift).
- Run `npm test` (both suites) and make sure it passes before you merge. First-time setup: `npm install && npx playwright install chromium`. `npm run test:fast` takes a second and needs no setup: use it while you work.

## Definition of done

Every change, however small, goes through all three before it's committed. Fix what they find in the same change, then run them again; say in the commit or reply what was checked and anything that couldn't be.

1. **Code review.** Read the whole diff as a reviewer, not as its author (the `/code-review` skill helps). Look for bugs and edge cases: input on touch, mouse and keyboard; slow frames on phones; sleep, walks and other behaviors already running; reduced motion; no WebGL; old saves and reloads. Check that comments and requirement IDs in the code are right, and that there's no dead or debug code left.
2. **Spec review.** Every requirement the change touches says exactly what the code now does, including the numbers, and the acceptance check still tests it. New behavior has its own ID. Go through the "Keep the spec and docs in step" table below. Where the spec and code disagree and you can't tell which is right, ask.
3. **QA.** `npm test` passes, with a check added or updated for the change wherever it can be automated. Then try the change in a real browser (Playwright is fine): desktop, and a phone size using real touch input where the change involves touch. Do the smoke-test steps in `SPEC.md` §21 that the change touches, and look at screenshots. The console must stay clean. Anything that depends on timing (flicks, strokes, quick taps) must also hold up on a slow machine: run its checks again with the CPU slowed down (Chrome DevTools Protocol `Emulation.setCPUThrottlingRate` at 4–6), because GitHub's CI machines are slower than a dev box. GitHub runs the fast checks on every push, and the full QA on pull requests and before every deploy: a push to `main` is only published once the full QA passes.

## Keep the spec and docs in step

The docs are part of the change, not a follow-up. A change isn't done until everything that describes it is true again, in the same commit. Before you commit, go through this list and update whatever the change touches:

| If the change… | Update |
| --- | --- |
| Adds, changes or removes anything a player can see or do, or any number (rates, timings, thresholds) | The requirement in `SPEC.md`. New behavior gets a new ID; dropped behavior is marked **Removed in vX.Y** with the reason, never deleted or renumbered. |
| Changes `SPEC.md` in any way that matters | The version and date on the spec's status line, and a change log entry (§22) saying what changed and why. |
| Can be checked automatically | A check in `tests/fast.mjs` (no page needed) or `tests/qa.cjs` (in the browser), and the 🤖 marker on the requirement. |
| Changes a step a person would do by hand | The smoke test and state-setup notes in `SPEC.md` §21. |
| Adds, renames, moves or removes a file | The code map in `SPEC.md` §21, the file table in `README.md`, and the `SHELL` list and `VERSION` in `sw.js` if the app needs the file offline. |
| Changes how to install, play, run or test the app | `README.md`. |
| Picks up an idea from `SPEC.md` §20 (Future ideas) | Write it as requirements in the right section and remove it from §20. |
| Visibly changes the room, the pet or the layout | The matching screenshots in `docs/media/`. |
| Changes how we work (tools, commands, this checklist) | This file. |

A refactor with no behavior change needs no spec change, but still check the code map and file table.

When you notice a doc that's already wrong, fix it, even if your change didn't cause it. If you can't tell whether the spec or the code is right, ask instead of guessing.
