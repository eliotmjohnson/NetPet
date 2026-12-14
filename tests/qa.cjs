// Automated QA for Net Pet. Each check names the SPEC.md requirement it covers.
// Run: npm test   (needs Playwright with Chromium: npx playwright install chromium)
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".md": "text/plain" };

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const file = path.join(ROOT, url === "/" ? "index.html" : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, () => r(server)));
}

const results = [];
let consoleProblems = [];
function check(id, ok, detail = "") {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}${detail ? `  (${detail})` : ""}`);
}

(async () => {
  const server = await serve();
  const BASE = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();

  async function newPage(opts = {}, init) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.on("pageerror", (e) => consoleProblems.push(`pageerror: ${e.message} @ ${(e.stack || "").split("\n").slice(1, 3).join(" ").trim()}`));
    page.on("console", (m) => {
      // Headless Chromium's software GPU logs performance notes; they aren't from the app.
      if (/GL Driver Message|GPU stall/.test(m.text())) return;
      if (m.type() === "error" || m.type() === "warning") consoleProblems.push(`${m.type()}: ${m.text()}`);
    });
    return page;
  }
  const status = (p) => p.locator("#status").innerText();
  const btn = (p, a) => p.locator(`[data-action="${a}"]`);
  /** Make the app save now and return the saved state. */
  async function saved(p) {
    return p.evaluate(() => {
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("netpet:v1"));
    });
  }
  /** Edit the save from another page (the app overwrites edits made on its own page), then open the app. */
  async function withSave(p, edit, arg) {
    await p.goto(`${BASE}/README.md`);
    await p.evaluate(
      ([fn, a]) => {
        const s = JSON.parse(localStorage.getItem("netpet:v1"));
        new Function("s", "a", fn)(s, a);
        localStorage.setItem("netpet:v1", JSON.stringify(s));
      },
      [edit, arg],
    );
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(600);
  }
  /** Press on the ball, drag it by (dx, dy) px per step, then let go: right away (a flick) or after a pause (a drop). */
  function dragBall(p, dx, dy, steps, pause) {
    return p.evaluate(
      ([dx, dy, steps, pause]) =>
        new Promise((done) => {
          const el = document.getElementById("ball");
          const r = el.getBoundingClientRect();
          let x = r.left + r.width / 2;
          let y = r.top + r.height / 2;
          const send = (type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, isPrimary: true, clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1 }));
          const letGo = () => {
            send("pointerup");
            el.click();
            done();
          };
          send("pointerdown");
          let i = 0;
          const move = () => {
            if (i++ >= steps) return pause ? setTimeout(letGo, pause) : letGo();
            x += dx;
            y += dy;
            send("pointermove");
            setTimeout(move, 16);
          };
          move();
        }),
      [dx, dy, steps, pause],
    );
  }
  async function waitEnabled(p, a, ms = 20000) {
    await p.waitForFunction((a) => !document.querySelector(`[data-action="${a}"]`).disabled, a, { timeout: ms });
  }

  try {
    /* ---------- fresh pet, layout, basic actions ---------- */
    let p = await newPage();
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(500);
    check("NP-GREET-01 first-visit greeting", (await status(p)).startsWith("Meet your new Net Pet!"));
    const labels = await p.locator(".need-label").allInnerTexts();
    check("NP-UI-03 needs order", labels.join(",") === "Food,Water,Love,Fun,Energy,Clean,Potty", labels.join(","));
    const actions = await p.locator("[data-action]").evaluateAll((els) => els.map((e) => e.dataset.action));
    check("NP-UI-04 action order", actions.join(",") === "feed,water,treat,play,walk,bath,train,lights,clean");
    check("NP-ACT-CLEAN-01 Clean disabled with no messes", await btn(p, "clean").isDisabled());

    await btn(p, "feed").click();
    let s = await saved(p);
    check("NP-ACT-FEED-01 feed fills bowl and counts", s.food >= 2 && s.stats.feeds === 1 && (await status(p)).includes("food bowl"));
    await withSave(p, "s.food = 3; s.water = 3; s.needs.hunger = 90; s.needs.thirst = 90;");
    await btn(p, "feed").click();
    check("NP-ACT-FEED-02 full food bowl reported in status", (await status(p)).includes("food bowl is already full"));
    await btn(p, "water").click();
    check("NP-ACT-WATER-02 full water bowl reported in status", (await status(p)).includes("water bowl is already full"));

    await withSave(p, "s.water = 0; s.stats.waters = 0;");
    await btn(p, "water").click();
    s = await saved(p);
    check("NP-ACT-WATER-01 water fills bowl and counts refills", s.water >= 2 && s.stats.waters === 1, `waters=${s.stats.waters}`);

    /* ---------- sleeping pet ---------- */
    await withSave(p, "s.asleep = true; s.lightsOff = true; s.needs.energy = 40; s.food = 3;");
    await btn(p, "feed").click();
    check("NP-ACT-FEED-02 sleeping pet stays quiet at full bowl", !(await p.locator("#bubble.show").count()));
    const floorSpot = await p.locator("#stage").boundingBox();
    await p.mouse.click(floorSpot.x + floorSpot.width * 0.32, floorSpot.y + floorSpot.height * 0.72);
    check("NP-INT-ROOM-04 room click while asleep gives feedback", (await status(p)).includes("is asleep"));
    await p.evaluate(() => (document.getElementById("status").textContent = ""));
    await p.mouse.click(floorSpot.x + floorSpot.width * 0.5, floorSpot.y + floorSpot.height * 0.12);
    check("NP-INT-ROOM-01 clicks on the wall do nothing", (await status(p)) === "");
    await btn(p, "treat").click();
    await p.waitForTimeout(300);
    s = await saved(p);
    check(
      "NP-LIGHT-03 waking the pet turns the lights on",
      !s.lightsOff && !s.asleep && (await status(p)).includes("lights are back on") &&
        (await btn(p, "lights").innerText()).includes("Lights off"),
    );

    /* ---------- walk ---------- */
    await withSave(p, "s.needs.energy = 90; s.needs.bladder = 20; s.stats.walks = 0;");
    await btn(p, "walk").click();
    await p.waitForTimeout(400);
    const disabled = await p.locator("[data-action]").evaluateAll((els) => els.every((e) => e.disabled));
    check("NP-ACT-WALK-03 buttons locked during walk", disabled);
    await waitEnabled(p, "bath");
    s = await saved(p);
    check("NP-ACT-WALK-04 walk results applied once", s.stats.walks === 1 && s.needs.bladder > 95, `walks=${s.stats.walks}`);

    await withSave(p, "s.stats.walks = 0; s.needs.bladder = 20;");
    await btn(p, "walk").click();
    await p.waitForTimeout(2500);
    s = await saved(p); // the page saving mid-walk, as when it's closed
    check("NP-ACT-WALK-06 walk counts if the page closes mid-walk", s.stats.walks === 1 && s.needs.bladder > 95);
    await waitEnabled(p, "bath");
    s = await saved(p);
    check("NP-ACT-WALK-06 and isn't counted twice", s.stats.walks === 1, `walks=${s.stats.walks}`);

    /* ---------- time away, messes ---------- */
    await withSave(p, "s.lastSeen -= 36 * 3600e3; s.needs.bladder = 5; s.messes = [];");
    const st = await status(p);
    check("NP-GREET-03 36 h greeting mentions accident", st.includes("36 hours") && st.includes("accident"), st);
    check("NP-AWAY-05 messes appear while away", (await p.locator("#messes .mess").count()) > 0);
    await btn(p, "clean").click();
    check("NP-ACT-CLEAN-02 Clean removes all messes", (await p.locator("#messes .mess").count()) === 0);

    const spots = await p.evaluate(async () => {
      const { messSpot, MAX_MESSES, MESS_MIN, MESS_MAX, MESS_GAP } = await import("/js/needs.js");
      let ok = true;
      for (let run = 0; run < 300; run++) {
        const messes = [];
        for (let i = 0; i < MAX_MESSES; i++) messes.push({ x: messSpot(messes) });
        for (const a of messes) {
          if (a.x < MESS_MIN || a.x > MESS_MAX) ok = false;
          for (const b of messes) if (a !== b && Math.abs(a.x - b.x) < MESS_GAP) ok = false;
        }
      }
      return ok;
    });
    check("NP-MESS-05 messes never overlap each other or the bowls", spots);

    /* ---------- profile ---------- */
    await p.locator("details.more summary").click();
    const memories = await p.locator("#stat-list dt").allInnerTexts();
    check("NP-PROF-03 memories list", memories.join(",") ===
      "Meals served,Water refills,Treats,Pets,Fetches,Walks,Baths,Training sessions,Tricks shown off,Accidents", memories.join(","));
    await p.locator(".pet-name").fill("Biscuit");
    await p.locator(".pet-name").press("Enter");
    await p.reload();
    check("NP-INT-NAME-01 rename persists", (await p.locator(".pet-name").inputValue()) === "Biscuit");
    await p.locator(".pet-name").fill("   ");
    await p.locator(".pet-name").press("Enter");
    s = await saved(p);
    check("NP-INT-NAME-01 empty name falls back to Pixel", s.name === "Pixel");

    /* ---------- show off ---------- */
    await withSave(p, 's.learned = ["sit","paw","spin","highfive","roll","dead"]; s.stats.lessons = 5; s.stats.shows = 0; s.needs.energy = 90;');
    check("NP-TRAIN-07 button reads Show off", (await btn(p, "train").innerText()).includes("Show off"));
    await btn(p, "train").click();
    s = await saved(p);
    check("NP-TRAIN-07 show off counted separately", s.stats.shows === 1 && s.stats.lessons === 5, `shows=${s.stats.shows} lessons=${s.stats.lessons}`);
    const before = consoleProblems.length;
    for (let i = 0; i < 8; i++) {
      await p.waitForFunction(() => !document.querySelector('[data-action="train"]').disabled);
      await btn(p, "train").click();
      await p.waitForTimeout(250);
    }
    s = await saved(p);
    check("NP-TRAIN-07 show off works every time with all tricks learned", s.stats.shows === 9 && consoleProblems.length === before, `shows=${s.stats.shows}`);

    /* ---------- bad save ---------- */
    await p.goto(`${BASE}/README.md`);
    await p.evaluate(() => localStorage.setItem("netpet:v1", "{bad json"));
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(400);
    check("NP-SAVE-04 unreadable save starts a fresh pet", (await status(p)).startsWith("Meet your new Net Pet!"));
    await p.context().close();

    /* ---------- training (random stubbed to always succeed) ---------- */
    p = await newPage({}, "Math.random = () => 0;");
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(300);
    for (let i = 0; i < 3; i++) {
      await waitEnabled(p, "train");
      await btn(p, "train").click();
      await p.waitForFunction(() => /learned|Good job/.test(document.getElementById("status").textContent), null, { timeout: 15000 });
    }
    s = await saved(p);
    check("NP-TRAIN-05/06 three successes learn Sit", s.learned.includes("sit") && s.stats.lessons === 3, `lessons=${s.stats.lessons}`);
    await p.context().close();

    /* ---------- personality and memory ---------- */
    p = await newPage();
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(500);
    s = await saved(p);
    const TRAIT_IDS = ["playful", "sleepy", "foodie", "cuddly", "curious", "chatty"];
    const twoTraits = (m) => m?.traits?.length === 2 && m.traits[0] !== m.traits[1] && m.traits.every((t) => TRAIT_IDS.includes(t));
    check("NP-PERS-01 a new pet has two different traits", twoTraits(s.mind), JSON.stringify(s.mind?.traits));
    await withSave(p, "delete s.mind;");
    const older = (await saved(p)).mind;
    await p.reload();
    await p.waitForTimeout(400);
    const olderAgain = (await saved(p)).mind;
    check("NP-PERS-01 an older save gets traits once and keeps them", twoTraits(older) && older.traits.join() === olderAgain.traits.join());
    const hour = await p.evaluate(() => String(new Date().getHours()));
    check("NP-MEM-07 each visit is counted in its hour of the day", (await saved(p)).mind.visits[hour]?.length === 1);

    const unit = await p.evaluate(async () => {
      const M = await import("/js/mind.js");
      const mk = (traits) => ({ mind: { ...M.newMind(), traits } });
      const noon = new Date(2026, 5, 10, 12, 0).getTime();
      const MIN = 60000, DAY = 86400000;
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
      return r;
    });
    check("NP-PERS-02 traits change how likely behaviors are", unit.weights);
    check("NP-PERS-03 chatty pets think out loud more, in character", unit.chatty && unit.traitLine);
    check("NP-MEM-01 moments are kept for a week, 12 at most, pets every 10 minutes", unit.pets && unit.kept, JSON.stringify(unit));
    check("NP-MEM-02 recent moments come back as thoughts, then fade", unit.reminisce && unit.reminisceTrick);
    check("NP-MEM-03 the pet dreams about the last 24 hours", unit.dream);
    check("NP-MEM-06 the favorite thing is what you do most together", unit.favorite);
    check("NP-MEM-07 an hour with visits on 3 earlier days is a usual time", unit.routine && unit.routineForgets);
    check("NP-PROF-05 diary sentences and day labels", unit.diary && unit.diaryDays, JSON.stringify(unit));

    await btn(p, "feed").click();
    s = await saved(p);
    check("NP-MEM-01 feeding is remembered", s.mind.moments[0]?.k === "feed" && Object.values(s.mind.days).some((d) => d.feed === 1));
    await p.locator("details.more summary").click();
    const diaryText = await p.locator("#diary").innerText();
    check("NP-PROF-05 the diary shows what happened today", diaryText.startsWith("Today") && diaryText.includes("You filled my food bowl."), diaryText);
    const traitNames = await p.locator("#traits b").allInnerTexts();
    const about = await p.locator("#about").innerText();
    check(
      "NP-PROF-06 the profile shows personality, favorite thing and routine",
      traitNames.length === 2 && traitNames.every((n) => s.mind.traits.includes(n.toLowerCase())) && about.includes("Favorite thing") &&
        about.includes("Still learning your routine") && about.includes("Puppy · Young in 3 days"),
      `${traitNames} | ${about}`,
    );

    /* ---------- growing up ---------- */
    const grow = await p.evaluate(async () => {
      const G = await import("/js/growth.js");
      const { decay } = await import("/js/needs.js");
      const D = 86400000, now = Date.now();
      const born = (days) => now - days * D;
      const r = {};
      r.stages = [0, 2.9, 3, 13.9, 14, 89.9, 90, 400].map((d) => G.stageOf(born(d), now).id).join() ===
        "puppy,puppy,young,young,adult,adult,senior,senior";
      r.next = G.nextStage(born(1.5), now).stage.id === "young" && G.nextStage(born(1.5), now).inDays === 2 && G.nextStage(born(95), now) === null;
      const l = (d) => G.looks(born(d), now);
      const near = (a, b) => Math.abs(a - b) < 1e-9;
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
      return r;
    });
    check("NP-GROW-01 life stage comes from age", grow.stages && grow.next, JSON.stringify(grow));
    check("NP-GROW-02 the pet grows gradually and grays as a senior", grow.looks, JSON.stringify(grow));
    check("NP-GROW-03 puppies and seniors behave their age", grow.weights && grow.bladder, JSON.stringify(grow));
    check("NP-UI-08 the header shows life stage and age", (await p.locator("#age").innerText()) === "Puppy · Born today");
    await withSave(p, "s.born -= 5 * 864e5; s.stage = 'puppy'; s.asleep = false; s.lightsOff = false;");
    await p.waitForFunction(() => /grew up/.test(document.getElementById("status").textContent), null, { timeout: 15000 }).catch(() => {});
    const grewStatus = await status(p);
    s = await saved(p);
    check(
      "NP-GROW-05 reaching a new stage is celebrated once and goes in the diary",
      grewStatus === `${s.name} grew up! ${s.name} is a young pup now.` && s.stage === "young" && Object.values(s.mind.days).some((d) => d.grew === "young") &&
        (await p.locator("#age").innerText()) === "Young · 5 days old",
      `"${grewStatus}" stage=${s.stage}`,
    );
    await withSave(p, "s.born -= 30 * 864e5; delete s.stage; s.asleep = false;");
    await p.waitForTimeout(3000);
    s = await saved(p);
    check("NP-GROW-05 a pet from before v1.9 doesn't celebrate stages it already had", s.stage === "adult" && !/grew up/.test(await status(p)));
    await withSave(p, "s.born = Date.now(); s.stage = 'puppy';");

    await withSave(p, "s.lastSeen -= 8 * 3600e3; s.needs.love = 90; s.mind.clingyUntil = 0;");
    s = await saved(p);
    const today = await p.evaluate(async () => (await import("/js/mind.js")).dayKey());
    check("NP-MEM-04 time apart goes in the diary", s.mind.days[today]?.alone === 8, JSON.stringify(s.mind.days[today]));
    const clingyLeft = s.mind.clingyUntil - Date.now();
    check("NP-MEM-05 after 6 hours apart the pet stays close for 10 minutes", clingyLeft > 9 * 60000 && clingyLeft <= 10 * 60000, `${Math.round(clingyLeft / 1000)} s`);
    await p.context().close();

    // Back at a usual time after 2 hours, with food in the bowl: waiting at the door, then news.
    p = await newPage({}, `addEventListener("DOMContentLoaded", () => {
      window.__said = [];
      const b = document.getElementById("bubble");
      if (!b) return; // the README page, where the test edits the save
      new MutationObserver(() => window.__said.push(b.textContent)).observe(b, { childList: true, characterData: true, subtree: true });
    });`);
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(300);
    await withSave(p, `
      const key = (n) => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      s.mind.visits = { [new Date().getHours()]: [key(1), key(2), key(3)] };
      s.lastSeen -= 2 * 3600e3; s.asleep = false; s.lightsOff = false;
      s.needs = { hunger: 45, thirst: 90, love: 95, fun: 90, energy: 90, hygiene: 90, bladder: 95 }; s.food = 3;
    `);
    await p.waitForFunction(() => window.__said?.includes("I ate from my bowl while you were gone!"), null, { timeout: 15000 }).catch(() => {});
    const heard = await p.evaluate(() => window.__said);
    check("NP-MEM-08 at a usual time the pet knew you'd come", heard.includes("I knew you'd come now!"), heard.join(" | "));
    check("NP-GREET-05 the pet tells you what happened while you were away", heard.includes("I ate from my bowl while you were gone!"), heard.join(" | "));
    await p.context().close();

    /* ---------- 3D room ---------- */
    p = await newPage();
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(3500); // let the intro finish
    const has3d = await p.evaluate(() => !document.getElementById("stage").classList.contains("no-3d") && !!document.getElementById("room3d").getContext("webgl2"));
    check("NP-3D-01 the room renders in 3D", has3d);
    const shot = await p.locator("#stage").screenshot();
    check("NP-3D-01 the room isn't blank", shot.length > 30000, `${shot.length} bytes`);
    const petsBefore = (await saved(p)).stats.pets;
    await p.locator("#pet").click();
    s = await saved(p);
    check("NP-INT-PET-01 clicking the 3D pet pets it", s.stats.pets === petsBefore + 1);
    for (let i = 0; i < 4; i++) await p.locator("#pet").click();
    const s2 = await saved(p);
    check("NP-INT-PET-07 rapid petting gives bond once a minute", s2.stats.pets === petsBefore + 5 && s2.bond === s.bond, `pets +${s2.stats.pets - petsBefore}, bond ${s.bond}→${s2.bond}`);
    await p.waitForTimeout(2500);
    const box = await p.locator("#stage").boundingBox();
    const target = { x: box.x + box.width * 0.32, y: box.y + box.height * 0.72 };
    await p.mouse.click(target.x, target.y);
    // The pet may wander off again after arriving, so look for it reaching the spot at any point.
    let off = Infinity, petBox;
    for (let t = 0; t < 30 && !(off < (petBox?.height ?? 0)); t++) {
      await p.waitForTimeout(200);
      petBox = await p.locator("#pet").boundingBox();
      off = Math.hypot(petBox.x + petBox.width / 2 - target.x, petBox.y + petBox.height - target.y);
    }
    check("NP-INT-ROOM-01 the pet walks to the clicked floor spot", off < petBox.height, `${Math.round(off)}px away`);
    const playsBefore = (await saved(p)).stats.plays;
    await btn(p, "play").click();
    await p.waitForFunction((n) => {
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("netpet:v1")).stats.plays > n;
    }, playsBefore, { timeout: 15000 }).catch(() => {});
    s = await saved(p);
    check("NP-ACT-PLAY-02 the pet fetches the ball", s.stats.plays === playsBefore + 1);
    await p.waitForTimeout(2000);
    const ballBefore = s.ball;
    await dragBall(p, -6, 3, 10, 600);
    await p.waitForTimeout(800);
    const dropStatus = await status(p);
    s = await saved(p);
    const moved = Math.abs(s.ball.x - ballBefore.x) + Math.abs(s.ball.z - ballBefore.z) > 0.5;
    check("NP-ACT-PLAY-05 a ball dragged and let go slowly is put down there", moved && dropStatus === "You put the ball down." && s.stats.plays === playsBefore + 1, `${JSON.stringify(ballBefore)} → ${JSON.stringify(s.ball)}, "${dropStatus}"`);
    const putDown = s.ball;
    await p.reload();
    await p.waitForTimeout(600);
    s = await saved(p);
    check("NP-ACT-PLAY-05 the ball is still there after a reload", s.ball.x === putDown.x && s.ball.z === putDown.z, `${JSON.stringify(putDown)} → ${JSON.stringify(s.ball)}`);
    await dragBall(p, 40, -24, 6, 0);
    const flickStatus = await status(p);
    await p.waitForFunction((n) => {
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("netpet:v1")).stats.plays > n;
    }, playsBefore + 1, { timeout: 15000 }).catch(() => {});
    s = await saved(p);
    check("NP-ACT-PLAY-04 a flicked ball is thrown and fetched", flickStatus === "You threw the ball!" && s.stats.plays === playsBefore + 2, `"${flickStatus}", plays +${s.stats.plays - playsBefore}`);
    const said = [];
    await p.exposeFunction("__said", (t) => said.push(t));
    await p.evaluate(() => new MutationObserver(() => window.__said(document.getElementById("bubble").textContent)).observe(document.getElementById("bubble"), { childList: true, characterData: true, subtree: true }));
    await p.setViewportSize({ width: 700, height: 900 });
    await p.waitForTimeout(1200);
    check("NP-INT-RESIZE-01 the pet doesn't react to a resize", !said.some((t) => /room moved/.test(t)), said.join(" | "));
    await p.context().close();

    /* ---------- no WebGL ---------- */
    const noGL = await chromium.launch({ args: ["--disable-webgl", "--disable-webgl2"] });
    const q = await (await noGL.newContext()).newPage();
    const glErrors = [];
    q.on("pageerror", (e) => glErrors.push(e.message));
    q.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") glErrors.push(`${m.type()}: ${m.text()}`);
    });
    await q.goto(`${BASE}/`);
    await q.waitForTimeout(1500);
    await q.locator("#pet").click();
    await btn(q, "feed").click();
    const fallback = await q.evaluate(() => document.getElementById("stage").classList.contains("no-3d"));
    check("NP-3D-05 without WebGL the page still works", fallback && glErrors.length === 0 && (await q.locator(".no-3d-note").isVisible()), glErrors.join(" | "));
    const petVisible = await q.locator("#pet").evaluate((el) => getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)");
    check("NP-3D-05 without WebGL the pet can still be seen", petVisible);
    await btn(q, "play").click();
    await q.waitForTimeout(1500);
    const landed = await q.locator("#ball").evaluate((el) => !el.classList.contains("flying"));
    check("NP-3D-05 without WebGL a thrown ball lands", landed);
    await noGL.close();

    /* ---------- installable, full-screen app ---------- */
    p = await newPage();
    await p.goto(`${BASE}/`);
    const man = await p.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const m = await (await fetch(link.href)).json();
      const icons = await Promise.all(
        m.icons.map(
          (i) =>
            new Promise((res) => {
              const img = new Image();
              img.onload = () => res({ ...i, w: img.naturalWidth, h: img.naturalHeight });
              img.onerror = () => res({ ...i, w: 0, h: 0 });
              img.src = new URL(i.src, link.href).href;
            }),
        ),
      );
      return { ...m, icons };
    });
    const iconOk = (size, purpose) => man.icons.some((i) => i.sizes === `${size}x${size}` && i.purpose === purpose && i.w === size && i.h === size);
    check(
      "NP-PWA-01 manifest opens full screen with name, colors and scope",
      man.name === "Net Pet" && man.display === "fullscreen" && man.display_override?.[0] === "fullscreen" &&
        man.start_url === "./" && man.scope === "./" && !!man.theme_color && !!man.background_color,
    );
    check("NP-PWA-02 icons: 192, 512 and maskable 512, at their real sizes", iconOk(192, "any") && iconOk(512, "any") && iconOk(512, "maskable"));
    const ios = await p.evaluate(() => ({
      touch: document.querySelector('link[rel="apple-touch-icon"]')?.href,
      capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content,
      bar: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content,
      fit: document.querySelector('meta[name="viewport"]')?.content.includes("viewport-fit=cover"),
    }));
    const touchOk = ios.touch && (await p.evaluate(async (u) => (await fetch(u)).ok, ios.touch));
    check("NP-PWA-05 iOS home-screen icon and full-screen tags", touchOk && ios.capable === "yes" && ios.bar === "default" && ios.fit);

    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForTimeout(800);
    const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
    check("NP-PWA-03 service worker controls the page", controlled);
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForTimeout(1500);
    const offlineOk = await p.evaluate(() => !!document.querySelector(".need") && !document.getElementById("stage").classList.contains("no-3d"));
    check("NP-PWA-04 opens and runs offline", offlineOk);
    await p.context().setOffline(false);

    const appBtn = p.locator("#app-button");
    check("NP-PWA-06 browser tab offers full screen", (await appBtn.isVisible()) && (await appBtn.innerText()).includes("Full screen"));
    await p.context().close();

    // Chromium can't emulate an installed app, so answer the display-mode query as an installed app would.
    p = await newPage({}, `{
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes("display-mode: fullscreen") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    }`);
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(500);
    const inst = await p.evaluate(() => ({
      cls: document.documentElement.classList.contains("installed"),
      btn: document.getElementById("app-button").hidden,
    }));
    check("NP-PWA-07 installed app hides the full-screen button", inst.cls && inst.btn);
    await p.context().close();

    /* ---------- iPhone ---------- */
    p = await newPage({ ...devices["iPhone 13"] });
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(3500); // let the intro finish
    const iosBtn = p.locator("#app-button");
    const iosLabel = (await iosBtn.isVisible()) ? await iosBtn.innerText() : "(hidden)";
    await iosBtn.tap().catch(() => {});
    await p.waitForTimeout(300);
    const sheetOpen = await p.evaluate(() => document.getElementById("ios-install").open);
    await p.getByText("Got it").tap().catch(() => {});
    await p.waitForTimeout(300);
    const sheetClosed = await p.evaluate(() => !document.getElementById("ios-install").open);
    check("NP-PWA-09 iPhone Safari offers Add to Home Screen help", iosLabel.includes("Install") && sheetOpen && sheetClosed, iosLabel);
    // Stroke the pet up and down with a finger: on a phone that gesture would normally scroll the page.
    // The pet wanders on its own, so on a slow machine it can walk out from under the finger between
    // measuring it and touching down. Wait for it to stand still, stroke around its middle, and retry
    // only when the finger provably missed it; a stroke that lands on the pet must always pet it.
    const cdp = await p.context().newCDPSession(p);
    await p.evaluate(() => document.getElementById("pet").addEventListener("pointerdown", () => (window.__petDown = true)));
    let stroked = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      let pb = await p.locator("#pet").boundingBox();
      for (let still = 0; still < 20; still++) {
        await p.waitForTimeout(150);
        const nb = await p.locator("#pet").boundingBox();
        const moved = Math.abs(nb.x - pb.x) > 1 || Math.abs(nb.y - pb.y) > 1;
        pb = nb;
        if (!moved) break;
      }
      const petsAtStart = (await saved(p)).stats.pets;
      const cx = pb.x + pb.width / 2, cy = pb.y + pb.height / 2;
      await p.evaluate(() => (window.__petDown = false));
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy - 10 }] });
      for (let i = 1; i <= 28; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx, y: cy - 10 + (i % 2 ? 20 : 0) }] });
        await p.waitForTimeout(30);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await p.waitForTimeout(300);
      stroked = (await saved(p)).stats.pets - petsAtStart;
      if (stroked >= 1 || (await p.evaluate(() => window.__petDown))) break;
    }
    const touch = await p.evaluate(() => {
      const name = document.getElementById("pet-name");
      const small = [...document.querySelectorAll(".app button, .app summary, .swatch")]
        .filter((el) => el.offsetParent && !el.closest(".stage"))
        .filter((el) => { const r = el.getBoundingClientRect(); return r.height < 44 || r.width < 44; })
        .map((el) => el.id || el.className || el.tagName);
      return {
        keyboard: name.enterKeyHint === "done" && name.autocapitalize === "words",
        callout: getComputedStyle(document.querySelector(".app")).webkitTouchCallout === "none" || getComputedStyle(document.querySelector(".app")).userSelect === "none",
        small,
      };
    });
    check("NP-PWA-10 a finger stroke on the pet pets it instead of scrolling", stroked >= 1, `pets +${stroked}`);
    check("NP-PWA-10 touch targets are at least 44 px", touch.small.length === 0, touch.small.join(", "));
    // Flick the ball up the screen with a finger, toward the back wall: the held ball is stopped at the wall,
    // and headless frames are slow, so this also covers flicks measured from the pointer and on the events' clock.
    const bb = await p.locator("#ball").boundingBox();
    const bx = bb.x + bb.width / 2, by = bb.y + bb.height / 2;
    const scrollBefore = await p.evaluate(() => scrollY);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bx, y: by }] });
    for (let i = 1; i <= 4; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: bx + i * 30, y: by - i * 40 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(150);
    const flicked = await status(p);
    const scrolled = (await p.evaluate(() => scrollY)) - scrollBefore;
    check("NP-ACT-PLAY-04 a finger flick toward a wall throws the ball, without scrolling", flicked === "You threw the ball!" && scrolled === 0, `"${flicked}", scrolled ${scrolled}px`);
    check("NP-PWA-10 name keyboard and long-press behave like an app", touch.keyboard && touch.callout);
    await p.context().close();

    for (const [w, h, name] of [[1280, 800, "desktop"], [1180, 820, "tablet landscape"], [844, 390, "phone landscape"], [750, 342, "iPhone 13 landscape"], [667, 375, "small phone landscape"]]) {
      p = await newPage({ viewport: { width: w, height: h } });
      await p.goto(`${BASE}/`);
      await p.waitForTimeout(600);
      const lay = await p.evaluate(() => {
        const st = document.getElementById("stage").getBoundingClientRect();
        const nd = document.getElementById("needs").getBoundingClientRect();
        const page = document.documentElement;
        return { side: nd.left >= st.right - 1, overflow: page.scrollWidth > innerWidth, fits: st.bottom <= innerHeight + 1, noPageScroll: page.scrollHeight <= innerHeight + 1 };
      });
      check(`NP-PWA-08 ${name} ${w}x${h}: one screen, room beside the care panel`, lay.side && lay.fits && lay.noPageScroll && !lay.overflow, JSON.stringify(lay));
      await p.context().close();
    }

    /* ---------- time of day ---------- */
    for (const [hour, phase, night] of [[7, "dawn", false], [12, "day", false], [19, "dusk", false], [21, "night", true], [3, "night", true]]) {
      p = await newPage();
      await p.clock.setFixedTime(new Date(2026, 0, 15, hour, 0));
      await p.goto(`${BASE}/`);
      await p.waitForTimeout(300);
      const cls = await p.locator("#stage").getAttribute("data-sky");
      const isNight = await p.evaluate(async () => (await import("/js/brain.js")).isNight());
      check(`NP-TIME-01 ${hour}:00 is ${phase} for sky and sleepiness`, cls.includes(phase) && isNight === night, `${cls}, isNight=${isNight}`);
      await p.context().close();
    }

    /* ---------- small screens ---------- */
    for (const width of [320, 375]) {
      p = await newPage({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true });
      await p.goto(`${BASE}/`);
      await p.waitForTimeout(400);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      check(`NP-PLAT-04 no horizontal scroll at ${width}px`, !overflow);
      await p.context().close();
    }

    /* ---------- our own icons, no emoji ---------- */
    {
      const pictographic = /\p{Extended_Pictographic}/u;
      const files = ["index.html", "style.css", ...fs.readdirSync(path.join(ROOT, "js")).map((f) => `js/${f}`)];
      const found = [];
      for (const f of files)
        fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").forEach((line, i) => {
          if (pictographic.test(line)) found.push(`${f}:${i + 1}`);
        });
      p = await newPage();
      await p.goto(`${BASE}/`);
      await p.waitForTimeout(800);
      await btn(p, "feed").click();
      await p.locator("#pet").click();
      await p.waitForTimeout(300);
      const ui = await p.evaluate(() => ({
        buttons: [...document.querySelectorAll("[data-action] .e")].every((e) => e.querySelector("svg.icon")),
        needs: document.querySelectorAll(".need-icon svg.icon").length,
        face: !!document.querySelector("#mood svg.face"),
        hearts: document.querySelectorAll("#bond svg.icon").length,
        particles: [...document.querySelectorAll(".particle")].every((e) => e.querySelector("svg.icon")),
        brand: !!document.querySelector(".brand svg.icon"),
      }));
      check(
        "NP-UI-12 every icon is one of our own, and no emoji are used anywhere",
        !found.length && ui.buttons && ui.needs === 7 && ui.face && ui.hearts === 5 && ui.particles && ui.brand,
        `${found.join(", ")} ${JSON.stringify(ui)}`,
      );
      await p.context().close();
    }

    check("NP-PLAT-03 no console errors or warnings", consoleProblems.length === 0, consoleProblems.join(" | "));

    /* ---------- docs list every app file, and the offline cache has them ---------- */
    {
      const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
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

    /* ---------- the spec's 🤖 markers match what this suite checks ---------- */
    const tested = new Set();
    for (const r of results) {
      const m = r.id.match(/^(NP-[A-Z0-9]+(?:-[A-Z]+)?-)(\d+)((?:\/\d+)*)/);
      if (!m) continue;
      tested.add(m[1] + m[2]);
      for (const n of m[3].split("/").filter(Boolean)) tested.add(m[1] + n);
    }
    tested.add("NP-QA-01");
    const spec = fs.readFileSync(path.join(ROOT, "SPEC.md"), "utf8");
    const marked = new Set([...spec.matchAll(/^\| (NP-[A-Z0-9-]+) 🤖 \|/gm)].map((m) => m[1]));
    const unmarked = [...tested].filter((id) => !marked.has(id));
    const untested = [...marked].filter((id) => !tested.has(id));
    check("NP-QA-01 spec markers match the suite", !unmarked.length && !untested.length,
      [unmarked.length && `tested but not marked: ${unmarked}`, untested.length && `marked but not tested: ${untested}`].filter(Boolean).join("; "));
  } finally {
    await browser.close();
    server.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
