# Net Pet

A tiny 3D pet that lives in the browser, built as an installable, offline-capable web app. Plain HTML, CSS and JavaScript modules, no build step.

## Start here: SPEC.md

`SPEC.md` is the source of truth for what the app does: every requirement, with an ID (`NP-…`) and a pass/fail acceptance check. Read it before changing behavior, and use its "Where things live in the code" table (§21) to find the right files.

When you change behavior:
- Update the matching requirement in `SPEC.md` in the same commit, and add a line to its change log.
- Add or update the check in `tests/qa.cjs`, and keep the spec's 🤖 markers in sync (the suite fails if they drift).
- Run `npm test` and make sure it passes. First-time setup: `npm install && npx playwright install chromium`.

## Keep the spec and docs in step

The docs are part of the change, not a follow-up. A change isn't done until everything that describes it is true again, in the same commit. Before you commit, go through this list and update whatever the change touches:

| If the change… | Update |
| --- | --- |
| Adds, changes or removes anything a player can see or do, or any number (rates, timings, thresholds) | The requirement in `SPEC.md`. New behavior gets a new ID; dropped behavior is marked **Removed in vX.Y** with the reason, never deleted or renumbered. |
| Changes `SPEC.md` in any way that matters | The version and date on the spec's status line, and a change log entry (§22) saying what changed and why. |
| Can be checked automatically | A check in `tests/qa.cjs`, and the 🤖 marker on the requirement. |
| Changes a step a person would do by hand | The smoke test and state-setup notes in `SPEC.md` §21. |
| Adds, renames, moves or removes a file | The code map in `SPEC.md` §21, the file table in `README.md`, and the `SHELL` list and `VERSION` in `sw.js` if the app needs the file offline. |
| Changes how to install, play, run or test the app | `README.md`. |
| Picks up an idea from `SPEC.md` §20 (Future ideas) | Write it as requirements in the right section and remove it from §20. |
| Visibly changes the room, the pet or the layout | The matching screenshots in `docs/media/`. |
| Changes how we work (tools, commands, this checklist) | This file. |

A refactor with no behavior change needs no spec change, but still check the code map and file table.

When you notice a doc that's already wrong, fix it, even if your change didn't cause it. If you can't tell whether the spec or the code is right, ask instead of guessing.
