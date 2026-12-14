// Fast checks for Net Pet: the app's own logic, run straight in Node with no browser, plus the checks
// that keep the docs, the offline cache and the spec's 🤖 markers in step. Each check names the
// SPEC.md requirement it covers. Runs in a second or two with nothing to install: npm run test:fast
// The browser suite (tests/qa.cjs) covers everything that needs a page; npm test runs both.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as M from "../js/mind.js";
import * as G from "../js/growth.js";
import { decay, messSpot, MAX_MESSES, MESS_MIN, MESS_MAX, MESS_GAP } from "../js/needs.js";
import { newPet, catchUp } from "../js/state.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const results = [];
function check(id, ok, detail = "") {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}${detail ? `  (${detail})` : ""}`);
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const MIN = 60000, HOUR = 3600000, DAY = 86400000;

/* ---------- messes ---------- */
{
  let ok = true;
  for (let run = 0; run < 300; run++) {
    const messes = [];
    for (let i = 0; i < MAX_MESSES; i++) messes.push({ x: messSpot(messes) });
    for (const a of messes) {
      if (a.x < MESS_MIN || a.x > MESS_MAX) ok = false;
      for (const b of messes) if (a !== b && Math.abs(a.x - b.x) < MESS_GAP) ok = false;
    }
  }
  check("NP-MESS-05 messes never overlap each other or the bowls", ok);
}

/* ---------- time away ---------- */
{
  // An adult pet, awake, with the given needs and bowls, then `hours` away.
  const away = (hours, edit = () => {}) => {
    const s = newPet();
    s.born -= 30 * DAY;
    edit(s);
    const events = catchUp(s, hours * HOUR);
    return { s, events };
  };
  const three = away(72, (s) => (s.needs.hunger = 90)).s.needs;
  const ten = away(240, (s) => (s.needs.hunger = 90)).s.needs;
  check("NP-AWAY-01 time away is simulated up to 3 days, no further", JSON.stringify(three) === JSON.stringify(ten), `${JSON.stringify(three)} vs ${JSON.stringify(ten)}`);

  const hour = away(1).s.needs.hunger;
  check("NP-AWAY-02 needs drain at half the normal rate while away", near(hour, 75 - 10.5, 1e-6), `hunger ${hour}`);

  const fed = away(8, (s) => Object.assign(s, { food: 3, water: 3 }));
  const unfed = away(8);
  const asleepBowls = away(2, (s) => Object.assign(s, { food: 3, water: 3, asleep: true, lightsOff: true, needs: { ...s.needs, hunger: 40, thirst: 40 } }));
  check(
    "NP-AWAY-03 while away the pet eats and drinks from its bowls, awake and below 50",
    fed.s.food === 0 && fed.s.water === 0 && fed.s.needs.hunger > unfed.s.needs.hunger && fed.s.needs.thirst > unfed.s.needs.thirst &&
      fed.events.includes("ate") && fed.events.includes("drank") && asleepBowls.s.food === 3 && asleepBowls.s.water === 3,
    `bowls ${fed.s.food}/${fed.s.water}, food ${Math.round(fed.s.needs.hunger)} vs ${Math.round(unfed.s.needs.hunger)}, water ${Math.round(fed.s.needs.thirst)} vs ${Math.round(unfed.s.needs.thirst)}`,
  );

  const tired = away(12, (s) => (s.needs.energy = 25));
  const dark = away(72, (s) => Object.assign(s, { lightsOff: true, needs: { ...s.needs, energy: 10 } }));
  check(
    "NP-AWAY-04 while away the pet sleeps below 20 energy and wakes at 96, not with the lights off",
    tired.events.includes("slept") && tired.s.needs.energy > 0 && !tired.s.asleep && dark.s.asleep,
    `energy ${Math.round(tired.s.needs.energy)}, lights-off pet asleep: ${dark.s.asleep}`,
  );
}

/* ---------- personality and memory ---------- */
{
  const mk = (traits) => ({ mind: { ...M.newMind(), traits } });
  const noon = new Date(2026, 5, 10, 12, 0).getTime();
  const r = {};
  r.weights =
    M.traitWeight(mk(["playful", "curious"]), "bringBall") === 2 &&
    M.traitWeight(mk(["playful", "curious"]), "sniff") === 2 &&
    M.traitWeight(mk(["foodie", "curious"]), "sniff") === 3 &&
    M.traitWeight(mk(["sleepy", "cuddly"]), "nap") === 1.6 &&
    M.traitWeight(mk(["sleepy", "chatty"]), "eat") === 1;
  r.chatty = M.thoughtChance(mk(["chatty", "sleepy"])) === 0.8 && M.thoughtChance(mk(["foodie", "sleepy"])) === 0.5;
  r.traitLine = [...M.TRAITS.sleepy.lines, ...M.TRAITS.foodie.lines].includes(M.traitLine(mk(["sleepy", "foodie"])));

  const a = mk(["sleepy", "foodie"]);
  M.remember(a, "pet", null, noon - 20 * MIN);
  M.remember(a, "pet", null, noon - 15 * MIN);
  M.remember(a, "pet", null, noon);
  r.pets = a.mind.moments.filter((m) => m.k === "pet").length === 2 && a.mind.days[M.dayKey(noon)].pet === 3;
  M.remember(a, "walk", null, noon - 8 * DAY);
  for (let i = 0; i < 20; i++) M.remember(a, "feed", null, noon);
  r.kept = a.mind.moments.length === M.MAX_MOMENTS && Object.keys(a.mind.days).length === 1;

  const w = mk(["sleepy", "foodie"]);
  M.remember(w, "walk", null, noon - 10 * MIN);
  r.reminisce = typeof M.reminisce(w, noon) === "string" && M.reminisce(w, noon + 25 * MIN) === null;
  M.remember(w, "learned", "Paw", noon);
  r.reminisceTrick = M.reminisce(w, noon + 40 * MIN) === 'I know "Paw" now!';

  const d = mk(["sleepy", "foodie"]);
  M.remember(d, "fetch", null, noon - 60 * MIN);
  r.dream = M.dream(d, noon)?.icon === "ball" && M.dream(d, noon + DAY) === null;

  const f = mk(["sleepy", "foodie"]);
  for (let i = 0; i < 2; i++) M.remember(f, "walk", null, noon);
  const none = M.favorite(f);
  M.remember(f, "walk", null, noon);
  const walks = M.favorite(f)?.label;
  for (let i = 0; i < 4; i++) M.remember(f, "fetch", null, noon);
  r.favorite = none === null && walks === "Going for walks" && M.favorite(f)?.label === "Playing fetch";

  const v = mk(["sleepy", "foodie"]);
  const at = (daysBack, h) => new Date(2026, 5, 10 - daysBack, h, 15).getTime();
  M.noteVisit(v, at(1, 18));
  M.noteVisit(v, at(2, 18));
  M.noteVisit(v, at(0, 18));
  const two = M.isUsualTime(v, at(0, 18));
  M.noteVisit(v, at(3, 18));
  r.routine = !two && M.isUsualTime(v, at(0, 18)) && !M.isUsualTime(v, at(0, 19)) && M.usualHours(v, at(0, 18)).join() === "18" && M.formatHour(18) === "6 pm" && M.formatHour(0) === "12 am";
  M.noteVisit(v, at(-15, 18)); // 15 days later, the visits above are forgotten
  r.routineForgets = v.mind.visits["18"].length === 1;

  r.diary = M.diaryLines({ alone: 50, feed: 2, walk: 1, learned: ["Sit", "Paw"], pet: 1 }).join(" ") ===
    'I waited for you for 2 days. You filled my food bowl 2 times. We went for a walk! I learned "Sit" and "Paw"! You pet me.';
  const days = mk(["sleepy", "foodie"]);
  for (const back of [0, 1, 2, 3]) M.remember(days, "bath", null, at(back, 10));
  r.diaryDays = M.diary(days, at(0, 12)).map((x) => x.label).join() === `Today,Yesterday,${new Date(at(2, 10)).toLocaleDateString("en-US", { weekday: "long" })}`;

  check("NP-PERS-02 traits change how likely behaviors are", r.weights);
  check("NP-PERS-03 chatty pets think out loud more, in character", r.chatty && r.traitLine);
  check("NP-MEM-01 moments are kept for a week, 12 at most, pets every 10 minutes", r.pets && r.kept, JSON.stringify(r));
  check("NP-MEM-02 recent moments come back as thoughts, then fade", r.reminisce && r.reminisceTrick);
  check("NP-MEM-03 the pet dreams about the last 24 hours", r.dream);
  check("NP-MEM-06 the favorite thing is what you do most together", r.favorite);
  check("NP-MEM-07 an hour with visits on 3 earlier days is a usual time", r.routine && r.routineForgets);
  check("NP-PROF-05 diary sentences and day labels", r.diary && r.diaryDays, JSON.stringify(r));
}

/* ---------- growing up ---------- */
{
  const now = Date.now();
  const born = (days) => now - days * DAY;
  const r = {};
  r.stages = [0, 2.9, 3, 13.9, 14, 89.9, 90, 400].map((d) => G.stageOf(born(d), now).id).join() ===
    "puppy,puppy,young,young,adult,adult,senior,senior";
  r.next = G.nextStage(born(1.5), now).stage.id === "young" && G.nextStage(born(1.5), now).inDays === 2 && G.nextStage(born(95), now) === null;
  const l = (d) => G.looks(born(d), now);
  r.looks = near(l(0).size, 0.72) && near(l(7).size, 0.86) && near(l(14).size, 1) && near(l(50).size, 1) &&
    near(l(0).ears, 1.25) && near(l(0).eyes, 1.2) && near(l(14).ears, 1) && near(l(14).eyes, 1) &&
    l(89).gray === 0 && near(l(105).gray, 0.5) && l(200).gray === 1 && l(NaN).size === 0.72;
  const at = (d) => ({ born: born(d) });
  r.weights = G.stageWeight(at(1), "zoomies", now) === 1.5 && G.stageWeight(at(1), "tumble", now) === 1 &&
    G.stageWeight(at(5), "tumble", now) === 0 && G.stageWeight(at(30), "nap", now) === 1 &&
    G.stageWeight(at(100), "nap", now) === 1.5 && G.stageWeight(at(100), "zoomies", now) === 0.4 &&
    G.speedFor(born(100), now) === 0.8 && G.speedFor(born(30), now) === 1;
  const drop = (d) => {
    const s = { born: born(d), asleep: false, messes: [], stats: { accidents: 0 }, needs: { hunger: 50, thirst: 50, love: 50, fun: 50, energy: 50, hygiene: 50, bladder: 90 } };
    decay(s, 10, 1, now);
    return 90 - s.needs.bladder;
  };
  r.bladder = near(drop(1) / drop(30), 1.25) && near(drop(30), 3.2);
  check("NP-GROW-01 life stage comes from age", r.stages && r.next, JSON.stringify(r));
  check("NP-GROW-02 the pet grows gradually and grays as a senior", r.looks, JSON.stringify(r));
  check("NP-GROW-03 puppies and seniors behave their age", r.weights && r.bladder, JSON.stringify(r));
}

/* ---------- no emoji in the code (the browser suite checks the page shows our icons) ---------- */
{
  const pictographic = /\p{Extended_Pictographic}/u;
  const files = ["index.html", "style.css", ...fs.readdirSync(path.join(ROOT, "js")).map((f) => `js/${f}`)];
  const found = [];
  for (const f of files)
    read(f).split("\n").forEach((line, i) => {
      if (pictographic.test(line)) found.push(`${f}:${i + 1}`);
    });
  check("NP-UI-12 no emoji in the page, the styles or the scripts", !found.length, found.join(", "));
}

/* ---------- the name field's hover hint is for mice only ---------- */
{
  // On touch screens :hover sticks to the last thing tapped, so a hover style outside
  // @media (hover: hover) would keep the editing box up after renaming.
  let css = read("style.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (let at; (at = css.indexOf("@media (hover: hover)")) >= 0; ) {
    let i = css.indexOf("{", at) + 1;
    for (let depth = 1; depth; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    css = css.slice(0, at) + css.slice(i);
  }
  check("NP-INT-NAME-01 the name field's hover hint is only for devices that can hover", !/\.pet-name:hover/.test(css));
}

/* ---------- docs list every app file, and the offline cache has them ---------- */
{
  const readme = read("README.md"), specText = read("SPEC.md"), sw = read("sw.js");
  const shell = [...sw.matchAll(/^\s*"([^"]+)",?$/gm)].map((m) => m[1]);
  const files = [
    ...fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`),
    ...fs.readdirSync(path.join(ROOT, "icons")).filter((f) => f.endsWith(".png")).map((f) => `icons/${f}`),
  ];
  const problems = [];
  for (const f of files) {
    if (!shell.includes(f)) problems.push(`${f} not cached in sw.js`);
    if (f.startsWith("js/") && !readme.includes(`\`${f}\``)) problems.push(`${f} missing from README`);
    if (f.startsWith("js/") && !specText.includes(`\`${f}\``)) problems.push(`${f} missing from SPEC code map`);
  }
  for (const f of shell) if (f !== "./" && !fs.existsSync(path.join(ROOT, f))) problems.push(`sw.js caches missing ${f}`);
  check("NP-QA-02 README, spec code map and offline cache list every app file", !problems.length, problems.join("; "));
}

/* ---------- the spec's 🤖 markers match what the two suites check ---------- */
{
  // Every requirement ID that a check() in this file or the browser suite names, e.g.
  // "NP-ACT-FEED-01 …", or "NP-TRAIN-05/06 …" for two IDs at once.
  const tested = new Set();
  for (const f of ["tests/fast.mjs", "tests/qa.cjs"])
    for (const m of read(f).matchAll(/check\(\s*["`](NP-[A-Z0-9]+(?:-[A-Z]+)?-)(\d+)((?:\/\d+)*)/g)) {
      tested.add(m[1] + m[2]);
      for (const n of m[3].split("/").filter(Boolean)) tested.add(m[1] + n);
    }
  const marked = new Set([...read("SPEC.md").matchAll(/^\| (NP-[A-Z0-9-]+) 🤖 \|/gm)].map((m) => m[1]));
  const unmarked = [...tested].filter((id) => !marked.has(id));
  const untested = [...marked].filter((id) => !tested.has(id));
  check("NP-QA-01 spec markers match the two suites", !unmarked.length && !untested.length,
    [unmarked.length && `tested but not marked: ${unmarked}`, untested.length && `marked but not tested: ${untested}`].filter(Boolean).join("; "));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} fast checks passed`);
process.exit(failed.length ? 1 : 0);
