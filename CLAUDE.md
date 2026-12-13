# Net Pet

A tiny 3D pet that lives in the browser, built as an installable, offline-capable web app. Plain HTML, CSS and JavaScript modules, no build step.

## Start here: SPEC.md

`SPEC.md` is the source of truth for what the app does: every requirement, with an ID (`NP-…`) and a pass/fail acceptance check. Read it before changing behavior, and use its "Where things live in the code" table (§21) to find the right files.

When you change behavior:
- Update the matching requirement in `SPEC.md` in the same commit, and add a line to its change log.
- Add or update the check in `tests/qa.cjs`, and keep the spec's 🤖 markers in sync (the suite fails if they drift).
- Run `npm test` and make sure it passes. First-time setup: `npm install && npx playwright install chromium`.
