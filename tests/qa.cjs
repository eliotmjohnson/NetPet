// Automated QA for Net Pet. Each check names the SPEC.md requirement it covers.
// Run: npm test   (needs Playwright with Chromium: npx playwright install chromium)
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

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
    await p.locator("#stage").click({ position: { x: 80, y: 340 } });
    check("NP-INT-ROOM-04 room click while asleep gives feedback", (await status(p)).includes("is asleep"));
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

    /* ---------- time of day ---------- */
    for (const [hour, phase, night] of [[7, "dawn", false], [12, "day", false], [19, "dusk", false], [21, "night", true], [3, "night", true]]) {
      p = await newPage();
      await p.clock.setFixedTime(new Date(2026, 0, 15, hour, 0));
      await p.goto(`${BASE}/`);
      await p.waitForTimeout(300);
      const cls = await p.locator("#window").getAttribute("class");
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

    check("NP-PLAT-03 no console errors or warnings", consoleProblems.length === 0, consoleProblems.join(" | "));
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
