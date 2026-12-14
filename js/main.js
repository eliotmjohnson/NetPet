import { load, save, forget, COLORS } from "./state.js";
import {
  NEEDS,
  NEED_META,
  TRICKS,
  decay,
  mood,
  bondInfo,
  clamp,
  clampNeeds,
} from "./needs.js";
import { PetView, PLACES } from "./pet-view.js";
import { Brain, pick, rand, isNight, skyPhase } from "./brain.js";
import { setupPwa } from "./pwa.js";
import { setupTabs, setupSheets, setupCareSheet } from "./nav.js";
import { icon, moodFace } from "./icons.js";
import { stageOf, nextStage, looks } from "./growth.js";
import {
  TRAITS,
  remember,
  noteVisit,
  isUsualTime,
  usualHours,
  formatHour,
  favorite,
  diary,
  joinList,
} from "./mind.js";

const $ = (id) => document.getElementById(id);
const loaded = load();
const state = loaded.state;
const view = new PetView(document);
const places = PLACES;
const pointer = {
  x: null,
  z: null,
  clientX: 0,
  clientY: 0,
  lastMove: performance.now(),
  idleNoticed: false,
};
const ctx = {
  state,
  view,
  places,
  change,
  render,
  cursorX: () => pointer.x,
  cursorZ: () => pointer.z,
  onLightsAutoOn: () => {
    const now = $("status").textContent;
    announce(`${now ? `${now} ` : ""}${state.name} is awake, so the lights are back on.`);
  },
};
const brain = new Brain(ctx);

/* ---------- state changes ---------- */

function change(d) {
  for (const [k, v] of Object.entries(d)) {
    if (k === "bond") state.bond = Math.max(0, state.bond + v);
    else if (NEEDS.includes(k)) state.needs[k] += v;
  }
  clampNeeds(state);
  render();
}

let resetting = false;
function persist() {
  // Keep the ball where it is (or where it's about to stop), across and in depth.
  const ball = view.ballRest();
  state.ball = { x: Math.round(ball.pct * 10) / 10, z: Math.round(ball.z * 100) / 100 };
  if (!resetting) save(state);
}

let statusTimer = 0;
function announce(text) {
  const el = $("status");
  el.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (el.textContent = ""), 5000);
}

/* ---------- rendering ---------- */

const needRows = {};
function buildNeeds() {
  const wrap = $("needs");
  for (const k of NEEDS) {
    const row = document.createElement("div");
    row.className = "need";
    row.innerHTML = `<span class="need-icon">${icon(NEED_META[k].icon)}</span>
      <span class="need-label">${NEED_META[k].label}</span>
      <div class="bar" role="progressbar" aria-label="${NEED_META[k].label}" aria-valuemin="0" aria-valuemax="100"><div class="fill"></div></div>`;
    wrap.append(row);
    needRows[k] = {
      row,
      bar: row.querySelector(".bar"),
      fill: row.querySelector(".fill"),
    };
  }
}

function buildSettings() {
  const sw = $("swatches");
  for (const [name, hex] of Object.entries(COLORS)) {
    const b = document.createElement("button");
    b.className = "swatch";
    b.style.background = hex;
    b.dataset.color = name;
    b.setAttribute("aria-label", `${name} color`);
    b.addEventListener("click", () => {
      state.color = name;
      render();
      persist();
      view.say(pick(["ooh, fancy!", "do I look cute?", "*admires self*"]));
    });
    sw.append(b);
  }
}

function renderMesses() {
  view.setMesses(state.messes, cleanMess);
}

function formatAge() {
  const days = Math.floor((Date.now() - state.born) / 86400000);
  return days > 0 ? `${days} day${days === 1 ? "" : "s"} old` : "Born today";
}

function render() {
  const m = mood(state);
  for (const k of NEEDS) {
    const v = Math.round(state.needs[k]);
    const r = needRows[k];
    r.fill.style.width = `${v}%`;
    r.bar.setAttribute("aria-valuenow", v);
    r.row.classList.toggle("low", v < 25);
    r.row.classList.toggle("mid", v >= 25 && v < 55);
  }
  setHtml("mood", `${moodFace(m.key)}<span>${m.label}</span>`);
  view.setTone(m.tone);
  view.setColor(COLORS[state.color] || COLORS.peach);
  view.setLooks(looks(state.born));
  $("pet").setAttribute(
    "aria-label",
    `${state.name} is ${m.label.toLowerCase()}. Press to pet.`,
  );
  const nameInput = $("pet-name");
  if (document.activeElement !== nameInput) nameInput.value = state.name;
  $("age").textContent = formatAge();
  const b = bondInfo(state.bond);
  setHtml(
    "bond",
    `<span class="hearts">${icon("heart").repeat(b.level)}${icon("heartEmpty").repeat(b.max - b.level)}</span> ${b.title}`,
  );
  $("bond").setAttribute(
    "aria-label",
    `Bond: ${b.title}, level ${b.level} of ${b.max}`,
  );
  view.setBowls(state.food, state.water);
  renderMesses();
  const stage = $("stage");
  stage.classList.toggle("dark", state.lightsOff);
  const sky = skyPhase();
  stage.dataset.sky = sky;
  stage.classList.toggle("night", sky === "night");
  view.setRoom({ sky, lightsOff: state.lightsOff });
  const lightsBtn = document.querySelector('[data-action="lights"]');
  setHtml("lights-icon", icon(state.lightsOff ? "bulb" : "moon"));
  lightsBtn.querySelector(".t").textContent = state.lightsOff
    ? "Lights on"
    : "Lights off";
  const trainBtn = document.querySelector('[data-action="train"] .t');
  trainBtn.textContent =
    state.learned.length === TRICKS.length ? "Show off" : "Train";
  for (const btn of document.querySelectorAll("[data-action]")) {
    btn.disabled =
      brain.locked ||
      (btn.dataset.action === "clean" && state.messes.length === 0);
  }
  for (const s of document.querySelectorAll(".swatch"))
    s.setAttribute("aria-pressed", s.dataset.color === state.color);
  renderDetails();
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const shown = {};
/** Set an element's HTML only when it changed, so the profile isn't rebuilt every second. */
function setHtml(id, html) {
  if (shown[id] === html) return;
  shown[id] = html;
  $(id).innerHTML = html;
}

/** "Puppy · Young in 2 days", or just "Senior" (NP-PROF-06). */
function lifeStage() {
  const next = nextStage(state.born);
  const now = stageOf(state.born).name;
  if (!next) return now;
  return `${now} · ${next.stage.name} in ${next.inDays} day${next.inDays === 1 ? "" : "s"}`;
}

/**
 * When the pet reaches a new life stage it celebrates, once, as soon as it's awake and free
 * (NP-GROW-05). A pet that skipped stages while you were away celebrates only the one it's in now.
 */
function checkGrowth() {
  const stage = stageOf(state.born);
  // Wait for a gap between behaviors, so it never cuts off a greeting, a meal or a walk.
  if (stage.id === state.stage || state.asleep || brain.locked || brain.current) return;
  state.stage = stage.id;
  remember(state, "grew", stage.id);
  persist();
  announce(`${state.name} grew up! ${state.name} is ${stage.id === "adult" ? "an adult" : stage.id === "young" ? "a young pup" : "a senior"} now.`);
  brain.run("grewUp", async (h) => {
    h.pose("jump");
    h.wag(true);
    h.eyes("happy");
    h.burst("sparkle", 4, 40);
    h.say(stage.grewUp, 3000);
    await h.wait(2600);
    h.pose("sit");
    await h.wait(800);
  });
}

/** Personality, favorite thing, routine and diary (NP-PROF-05/06). */
function renderMind() {
  setHtml(
    "traits",
    state.mind.traits
      .map((id) => TRAITS[id])
      .map((t) => `<li>${icon(t.icon, "trait-icon")}<b>${t.name}</b> <span>${t.blurb}</span></li>`)
      .join(""),
  );
  const fav = favorite(state);
  const hours = usualHours(state);
  setHtml(
    "about",
    `<div><dt>Favorite thing</dt><dd>${fav ? fav.label : "Still deciding"}</dd></div>` +
      `<div><dt>Life stage</dt><dd>${lifeStage()}</dd></div>` +
      `<div><dt>Expects you</dt><dd>${hours.length ? `Around ${joinList(hours.map(formatHour))}` : "Still learning your routine"}</dd></div>`,
  );
  const days = diary(state);
  setHtml(
    "diary",
    days.length
      ? days.map((d) => `<section><h3>${d.label}</h3><p>${esc(d.lines.join(" "))}</p></section>`).join("")
      : `<p class="diary-empty">Nothing yet. Let's make some memories!</p>`,
  );
}

function renderDetails() {
  renderMind();
  // The profile list's row values (NP-UI-06).
  setHtml("tricks-summary", `${state.learned.length} of ${TRICKS.length} learned`);
  const colorName = COLORS[state.color] ? state.color : "peach";
  setHtml("color-summary", `${colorName[0].toUpperCase()}${colorName.slice(1)}`);
  const list = $("trick-list");
  list.innerHTML = TRICKS.map((t) => {
    const learned = state.learned.includes(t.id);
    const p = learned ? 100 : Math.round(state.tricks[t.id] || 0);
    return `<li class="${learned ? "learned" : ""}"><span class="trick-name">${icon(learned ? "check" : "cap")} ${t.name}</span><span>${learned ? "learned" : `${p}%`}</span></li>`;
  }).join("");
  const st = state.stats;
  $("stat-list").innerHTML = [
    ["Meals served", st.feeds],
    ["Water refills", st.waters],
    ["Treats", st.treats],
    ["Pets", st.pets],
    ["Fetches", st.plays],
    ["Walks", st.walks],
    ["Baths", st.baths],
    ["Training sessions", st.lessons],
    ["Tricks shown off", st.shows],
    ["Accidents", st.accidents],
  ]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join("");
}

/* ---------- interactions ---------- */

const petTimes = [];
// Petting gives bond at most once a minute, so bond can't be farmed by tapping.
const PET_BOND_EVERY = 60000;
let lastPetBond = -Infinity;
function petPet(source) {
  if (brain.locked) return;
  const now = Date.now();
  if (state.asleep) {
    if (state.needs.energy < 60) {
      view.say(
        pick(["zzz… five more minutes", "*snore*… mm?", "*sleepy tail thump*"]),
        2000,
      );
      view.burst("zzz");
      change({ love: 2 });
      return;
    }
    brain.run("wake", async (h) => {
      h.eyes("half");
      h.pose("stretch");
      h.say("oh! hi!! I was napping");
      await h.wait(1500);
    });
    return;
  }
  while (petTimes.length && now - petTimes[0] > 10000) petTimes.shift();
  petTimes.push(now);
  state.stats.pets++;
  remember(state, "pet");
  const bond = now - lastPetBond >= PET_BOND_EVERY ? 1 : 0;
  if (bond) lastPetBond = now;
  change({ love: 6, fun: 1, bond });
  view.burst("heart", source === "tap" ? 2 : 1, 20);
  announce(`You pet ${state.name}.`);
  if (petTimes.length > 9 && state.needs.energy < 45) {
    petTimes.length = 0;
    brain.run("overpet", async (h) => {
      h.eyes("half");
      h.say("okay okay… that's enough pets for now");
      await h.wait(900);
      await h.walkTo(view.x < 50 ? view.x + 30 : view.x - 30);
      h.pose("sit");
      await h.wait(1500);
    });
    return;
  }
  if (["eat", "drink", "fetch", "bath", "train"].includes(brain.current)) {
    view.setWagFast(true);
    return;
  }
  brain.run("petted", async (h) => {
    h.pose("wiggle");
    h.eyes("happy");
    h.wag(true);
    h.say(
      pick(
        state.needs.love > 85
          ? ["I love you!!", "*melts*", "best. human. ever.", "*happy wiggle*"]
          : [
              "hehe",
              "more please!",
              "*leans into your hand*",
              "that spot!! that spot!",
            ],
      ),
    );
    await h.wait(1600);
    h.pose("sit");
    await h.wait(700);
  });
}

function cleanMess(id) {
  const mess = state.messes.find((m) => m.id === id);
  state.messes = state.messes.filter((m) => m.id !== id);
  if (mess) view.burstAtMess(mess);
  remember(state, "clean");
  change({ hygiene: 6, bond: 1 });
  announce("All clean!");
  persist();
  if (!state.asleep && !brain.locked && Math.random() < 0.6)
    view.say(pick(["thank you… *blushes*", "sorry about that", "much better!"]));
}

/** A walk counts once it starts: if the page is hidden or closed mid-walk, the owner still gets credit. */
let walkOwed = false;
function creditWalk() {
  if (!walkOwed) return;
  walkOwed = false;
  state.stats.walks++;
  remember(state, "walk");
  change({ bladder: 100, fun: 25, energy: -12, hygiene: -8, love: 8, bond: 3 });
}

const actions = {
  feed() {
    if (state.food >= 3) {
      announce(`${state.name}'s food bowl is already full.`);
      if (!state.asleep) view.say("my bowl's already full!");
      return;
    }
    state.food = 3;
    state.stats.feeds++;
    remember(state, "feed");
    change({ bond: 1 });
    view.burstAt(places.food, "food", 2);
    announce(`You filled ${state.name}'s food bowl.`);
    if (state.needs.hunger < 75 && !state.asleep) brain.runBehavior("eat");
    else if (!state.asleep)
      view.say(
        pick([
          "I'll save it for later!",
          "ooh, for me?",
          "*sniffs bowl approvingly*",
        ]),
      );
  },
  water() {
    if (state.water >= 3) {
      announce(`${state.name}'s water bowl is already full.`);
      if (!state.asleep) view.say("water bowl is already full");
      return;
    }
    state.water = 3;
    state.stats.waters++;
    remember(state, "water");
    change({ bond: 1 });
    view.burstAt(places.water, "water", 2);
    announce(`You filled ${state.name}'s water bowl.`);
    if (state.needs.thirst < 75 && !state.asleep) brain.runBehavior("drink");
    else if (!state.asleep) view.say("thanks! not thirsty yet");
  },
  treat() {
    const now = Date.now();
    state.treatTimes = state.treatTimes.filter((t) => now - t < 10 * 60000);
    state.treatTimes.push(now);
    state.stats.treats++;
    remember(state, "treat");
    announce(`You gave ${state.name} a treat.`);
    if (state.treatTimes.length > 4) {
      state.tummyUntil = now + 5 * 60000;
      remember(state, "tummy");
      change({ fun: -10, hunger: 4 });
      brain.run("tummy", async (h) => {
        h.pose("sulk");
        h.eyes("half");
        h.say("ugh… my tummy… too many treats", 3000);
        await h.wait(3000);
      });
      return;
    }
    change({ hunger: 8, love: 6, fun: 3, bond: 2 });
    brain.run("treat", async (h) => {
      h.eyes("wide");
      h.say(pick(["TREAT!!", "for me?!", "*gobbles*"]));
      h.pose("jump");
      h.wag(true);
      h.burst("treat", 1);
      await h.wait(1300);
      h.pose("sit");
      h.eyes("happy");
      await h.wait(800);
    });
  },
  play() {
    if (brain.locked) return;
    const target = view.x < 50 ? rand(62, 92) : rand(8, 38);
    view.throwBall(pointer.x ?? clamp(view.x + 10, 5, 95), target, pointer.z ?? 2.6);
    announce("You threw the ball!");
    chaseBall();
  },
  walk() {
    if (brain.locked) return;
    if (state.needs.energy < 10) {
      view.say("too sleepy for a walk…");
      return;
    }
    announce(`You take ${state.name} for a walk.`);
    brain.run(
      "walk",
      async (h) => {
        brain.locked = true;
        walkOwed = true;
        render();
        try {
          h.pose("jump");
          h.wag(true);
          h.say("W-WALK?!?!");
          h.burst("sparkle", 3);
          await h.wait(1200);
          await h.walkTo(118, true);
          $("away-banner").hidden = false;
          await h.wait(6500);
          creditWalk();
          $("away-banner").hidden = true;
          await h.walkTo(68, true);
          h.pose("sit");
          h.eyes("happy");
          h.say(
            pick([
              "that was the BEST walk",
              "I saw 3 dogs and a leaf!!",
              "I smelled EVERYTHING",
            ]),
          );
          h.burst("heart", 3);
          await h.wait(1800);
        } finally {
          brain.locked = false;
          $("away-banner").hidden = true;
          render();
          persist();
        }
      },
      { force: true },
    );
  },
  bath() {
    if (brain.locked) return;
    announce(`Bath time for ${state.name}.`);
    brain.run("bath", async (h) => {
      h.say(
        state.needs.hygiene < 40
          ? "okay… I do smell a little"
          : "nooo not the bath!",
      );
      h.pose("bath");
      h.eyes("half");
      for (let i = 0; i < 6; i++) {
        h.burst("bubbles", 2, 30);
        await h.wait(420);
      }
      h.pose("shake");
      h.eyes("closed");
      h.say("*shake shake shake*");
      h.burst("water", 3, 40);
      await h.wait(1200);
      state.stats.baths++;
      remember(state, "bath");
      h.change({ hygiene: 100, fun: -6, love: 3, bond: 1 });
      h.pose("sit");
      h.eyes("happy");
      h.say("…I do feel fluffy");
      await h.wait(1500);
    });
  },
  lights() {
    state.lightsOff = !state.lightsOff;
    render();
    persist();
    if (state.lightsOff) {
      announce("Lights out. Goodnight!");
      if (brain.locked) return;
      if (state.needs.energy < 85) brain.runBehavior("nap");
      else view.say("but I'm not sleepy!");
      return;
    }
    announce("Lights on.");
    if (!state.asleep || brain.locked) return;
    if (state.needs.energy >= 60) {
      brain.run("wake", async (h) => {
        h.eyes("half");
        h.pose("stretch");
        h.say("*blinks* is it morning?");
        await h.wait(1500);
      });
    } else view.say("*squints*… zzz");
  },
  train() {
    if (brain.locked) return;
    if (state.needs.energy < 12) return view.say("too tired to learn…");
    const next = TRICKS.find((t) => !state.learned.includes(t.id));
    if (!next) return showOff();
    state.stats.lessons++;
    remember(state, "train");
    const m = mood(state);
    const toneBonus = { great: 0.15, good: 0.08, ok: 0, bad: -0.15 }[m.tone];
    const chance = clamp(
      0.3 + bondInfo(state.bond).level * 0.08 + toneBonus,
      0.15,
      0.9,
    );
    announce(`You ask ${state.name} to ${next.name.toLowerCase()}.`);
    brain.run("train", async (h) => {
      await h.walkTo(50, false, 1.4);
      h.face(pointer.x, pointer.z);
      h.pose("sit");
      h.say("*tilts head*");
      await h.wait(900);
      h.change({ energy: -4, fun: 4, bond: 1 });
      if (Math.random() > chance) {
        h.pose(pick(["sniff", "chase", "wiggle"]));
        h.say(
          pick(["…was that it?", "*does something else entirely*", "huh?"]),
        );
        await h.wait(1500);
        announce(`Not quite. Keep practicing ${next.name}!`);
        return;
      }
      h.pose(next.pose);
      if (next.pose === "dead") h.eyes("closed");
      await h.wait(1600);
      state.tricks[next.id] = Math.min(100, (state.tricks[next.id] || 0) + 34);
      h.pose("sit");
      h.eyes("happy");
      if (state.tricks[next.id] >= 100) {
        state.learned.push(next.id);
        remember(state, "learned", next.name);
        h.change({ bond: 4, love: 4 });
        h.say(`I learned "${next.name}"!!`, 3000);
        h.burst("confetti", 3, 40);
        announce(`${state.name} learned ${next.name}!`);
      } else {
        h.say(pick(["did I do it?", "like that?!", "treat??"]));
        h.burst("star", 1);
        announce(`Good job! ${next.name}: ${state.tricks[next.id]}% learned.`);
      }
      persist();
      await h.wait(1600);
    });
  },
  clean() {
    if (!state.messes.length) return;
    state.messes = [];
    remember(state, "clean");
    change({ hygiene: 10, bond: 1 });
    announce("You cleaned up the room.");
    persist();
    if (!state.asleep)
      view.say(pick(["thank you… *blushes*", "sorry about that", "much better!"]));
  },
};

function showOff() {
  const id = pick(state.learned);
  const t = TRICKS.find((x) => x.id === id);
  state.stats.shows++;
  remember(state, "show");
  announce(`${state.name} shows off: ${t.name}!`);
  brain.run("train", async (h) => {
    await h.walkTo(50);
    h.say(`${t.name.toLowerCase()}? easy!`);
    await h.wait(600);
    h.pose(t.pose);
    if (t.pose === "dead") h.eyes("closed");
    await h.wait(1600);
    h.pose("sit");
    h.eyes("happy");
    h.burst("star", 3);
    h.change({ fun: 4, love: 2, energy: -2, bond: 1 });
    await h.wait(900);
  });
}

function onAccident() {
  remember(state, "accident");
  announce(`Uh oh, ${state.name} had an accident. Take them on walks!`);
  if (brain.locked) return;
  brain.run("accident", async (h) => {
    h.pose("sulk");
    h.eyes("half");
    h.say("oops… I couldn't hold it", 3000);
    await h.wait(2800);
  });
}

/* ---------- the ball ---------- */

/** After a throw: the pet chases the ball to where it stops and brings it back (NP-ACT-PLAY-02/03). */
function chaseBall() {
  if (brain.locked) return;
  if (state.asleep && state.needs.energy < 50) return view.say("zzz…");
  if (state.needs.energy < 12) return view.say("…too tired to chase it");
  const rest = view.ballRest();
  brain.run("fetch", async (h) => {
    h.eyes("wide");
    h.say("!!!");
    await h.wait(450);
    h.eyes(null);
    await h.walkTo(rest.pct, true, rest.z);
    // A flicked ball can still be bouncing or rolling: wait for it, then go to where it stopped.
    while (view.ballMoving) await h.wait(100);
    if (Math.abs(view.ballX - view.x) > 4 || Math.abs(view.ballZ - view.z) > 0.6) await h.walkTo(view.ballX, true, view.ballZ);
    h.hold(true);
    h.burst("sparkle", 2);
    await h.walkTo(pointer.x ?? 50, true, pointer.z ?? 2.4);
    h.hold(false);
    h.pose("beg");
    h.wag(true);
    state.stats.plays++;
    remember(state, "fetch");
    h.change({ fun: 18, energy: -6, love: 3, bond: 2 });
    h.say(pick(["again! again!", "throw it!!", "*drops ball at your feet*"]));
    await h.wait(1800);
  });
}

/** While the owner holds the ball up, an awake pet watches it and begs (NP-ACT-PLAY-06). */
function watchHeldBall() {
  if (brain.locked || state.asleep || ["eat", "drink", "bath", "train"].includes(brain.current)) return;
  brain.run("watchBall", async (h) => {
    h.eyes("wide");
    h.say(pick(["ooh! ball!", "throw it! throw it!", "*stares at the ball*"]), 1600);
    h.pose("beg");
    h.wag(true);
    while (view.grabbed) {
      h.face(view.ballX, view.ballZ);
      await h.wait(120);
    }
    h.face(null);
  });
}

/**
 * Pick the ball up by pressing on it and dragging; let go with a flick to throw it, or let go
 * slowly to put it down right there (NP-ACT-PLAY-04/05). A tap, or Enter on the ball, is Play (NP-ACT-PLAY-01).
 */
function setupBallDrag() {
  const ball = $("ball");
  let press = null;
  let dragged = false;
  // A press on the ball is handled when it ends (a tap is Play, a drag picks it up), so the click the
  // browser sends after it is swallowed. That click may not even reach the ball: a press passed on
  // from the pet (below) clicks their shared parent, the room, which would call the pet over.
  let swallowClickUntil = 0;
  document.addEventListener(
    "click",
    (e) => {
      if (performance.now() > swallowClickUntil) return;
      swallowClickUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  const startPress = (e) => {
    if (e.button > 0 || view.holding) return false;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    dragged = false;
    try {
      ball.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events have no real pointer to capture; the drag still works.
    }
    return true;
  };
  ball.addEventListener("pointerdown", startPress);
  // The pet's tap target sits above the ball's. A press right on the drawn ball (often at the pet's
  // feet after a fetch) still picks up the ball; anywhere else on the pet pets it (NP-3D-04).
  $("pet").addEventListener(
    "pointerdown",
    (e) => {
      const r = ball.getBoundingClientRect();
      const onBall = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 16;
      if (onBall && startPress(e)) e.stopPropagation();
    },
    true,
  );
  ball.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!dragged) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) return;
      if (!view.grabBall()) return (press = null);
      dragged = true;
      view.dragBall(press.x, press.y, press.t); // where the drag started counts toward the flick
      announce("You picked up the ball.");
      watchHeldBall();
    }
    // A fast flick can arrive as one event per frame with the rest coalesced into it: use them all.
    const moves = e.getCoalescedEvents?.() || [];
    for (const m of moves.length ? moves : [e]) view.dragBall(m.clientX, m.clientY, m.timeStamp || e.timeStamp);
  });
  const end = (e) => {
    if (!press || e.pointerId !== press.id) return;
    press = null;
    swallowClickUntil = performance.now() + 400;
    if (!dragged) {
      if (e.type === "pointerup") actions.play(); // a tap
      return;
    }
    dragged = false;
    // A cancelled gesture (the system took it over) puts the ball down rather than throwing it.
    const r = view.releaseBall(e.type === "pointerup", e.timeStamp);
    if (!r) return;
    if (r.thrown) {
      announce("You threw the ball!");
      chaseBall();
    } else {
      announce("You put the ball down.");
    }
  };
  ball.addEventListener("pointerup", end);
  ball.addEventListener("pointercancel", end);
  ball.addEventListener("click", (e) => {
    // Only clicks with no pointer press before them get here: Enter or Space on the focused ball.
    e.stopPropagation();
    actions.play();
  });
}

/* ---------- autonomous reactions to the user ---------- */

const clickTimes = [];
function onStageClick(e) {
  if (e.target.closest("#pet, #ball, .mess")) return;
  const spot = view.floorAt(e.clientX, e.clientY);
  if (!spot) return; // walls and empty space around the room
  const now = Date.now();
  while (clickTimes.length && now - clickTimes[0] > 1500) clickTimes.shift();
  clickTimes.push(now);
  if (brain.locked) return;
  if (state.asleep) {
    view.burst("zzz");
    announce(`${state.name} is asleep.`);
    return;
  }
  if (clickTimes.length >= 5) {
    clickTimes.length = 0;
    brain.run("startle", async (h) => {
      h.eyes("wide");
      h.pose("jump");
      h.say(pick(["eep!", "whoa whoa whoa", "what was THAT?!"]));
      await h.wait(1200);
    });
    return;
  }
  if (state.needs.love < 30 && Math.random() < 0.5) {
    view.faceToward(spot.pct, spot.z);
    view.say(pick(["…", "*pretends not to notice*", "hmph."]));
    return;
  }
  brain.run("come", async (h) => {
    h.say(pick(["coming!", "yes?", "*trots over*", "what is it?"]), 1600);
    await h.walkTo(spot.pct, state.needs.energy > 50, spot.z);
    h.pose("sit");
    h.wag(true);
    await h.wait(1400);
  });
}

function markActive() {
  pointer.lastMove = performance.now();
  pointer.idleNoticed = false;
}

function setupPointer() {
  document.addEventListener("pointerdown", markActive, true);
  document.addEventListener("keydown", markActive, true);
  document.addEventListener("pointermove", (e) => {
    pointer.clientX = e.clientX;
    pointer.clientY = e.clientY;
    markActive();
    const spot = view.floorAt(e.clientX, e.clientY);
    if (spot) {
      pointer.x = spot.pct;
      pointer.z = spot.z;
      return;
    }
    // Over the care panel (below the room, or beside it in landscape), keep the last floor spot
    // so Play throws from (and fetch returns to) where you were pointing. Anywhere else, forget it.
    if (!e.target.closest?.(".care")) pointer.x = pointer.z = null;
  });
  let stroke = 0;
  let last = null;
  const pet = $("pet");
  pet.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" && e.buttons === 0) return;
    if (last) stroke += Math.hypot(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    if (stroke > 260) {
      stroke = 0;
      petPet("stroke");
    }
  });
  pet.addEventListener("pointerleave", () => {
    last = null;
    stroke = 0;
  });
  pet.addEventListener("click", () => petPet("tap"));
  // A long press on the room shouldn't open the browser's image or link menu.
  $("stage").addEventListener("contextmenu", (e) => e.preventDefault());
  pet.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      petPet("tap");
    }
  });
  setupBallDrag();
  $("stage").addEventListener("click", onStageClick);
}

function checkIdle() {
  if (pointer.idleNoticed || brain.locked || state.asleep || brain.current)
    return;
  if (performance.now() - pointer.lastMove < 60000 || document.hidden) return;
  pointer.idleNoticed = true;
  brain.run("lookForYou", async (h) => {
    await h.walkTo(50);
    h.eyes("wide");
    h.pose("sit");
    h.say(
      pick(["hello? …you still there?", "*looks for you*", "are you busy?"]),
      3000,
    );
    await h.wait(3000);
  });
}

let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    creditWalk();
    persist();
    return;
  }
  // A tab opened in the background becomes visible without ever being hidden: that's no time apart.
  const gone = hiddenAt ? Date.now() - hiddenAt : 0;
  // An installed app often comes back from the background instead of reloading: that's a visit too.
  if (gone >= 20 * 60000) {
    noteVisit(state);
    missedYou(gone);
    persist();
  }
  if (gone < 20000 || brain.locked) return;
  if (state.asleep) return view.say("*ear twitch*");
  brain.run("welcomeBack", async (h) => {
    h.pose("jump");
    h.wag(true);
    h.eyes("wide");
    h.say(
      pick(["you came back!!", "where did you go?!", "I waited right here!"]),
    );
    h.burst("heart", 2);
    await h.wait(1600);
  });
});

/* ---------- greeting ---------- */

function formatDuration(ms) {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"}`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48)
    return `${hrs} hour${hrs === 1 ? "" : "s"}${mins % 60 ? ` ${mins % 60}m` : ""}`;
  return `${Math.floor(hrs / 24)} days`;
}

const HOUR = 3600000;

/** Time apart is remembered: in the diary, and as clinginess after a long absence (NP-MEM-01, NP-MEM-05). */
function missedYou(ms) {
  if (ms >= HOUR) remember(state, "alone", Math.floor(ms / HOUR));
  if (ms >= 6 * HOUR) state.mind.clingyUntil = Date.now() + 10 * 60000;
}

/** What the pet tells you about its time alone, or null (NP-GREET-05). */
function awayNews(events = []) {
  if (events.includes("accident")) return "I had an accident… sorry";
  if (events.includes("ate")) return "I ate from my bowl while you were gone!";
  if (events.includes("drank")) return "I drank from my water bowl!";
  if (events.includes("slept")) return "I had a big nap!";
  return null;
}

function greet(expected) {
  if (loaded.fresh) {
    announce(
      "Meet your new Net Pet! Tap them to pet them, and use the buttons below to take care of them.",
    );
    brain.run("intro", async (h) => {
      await h.wait(600);
      h.pose("jump");
      h.wag(true);
      h.say(`hi!! I'm ${state.name}!`, 3000);
      h.burst("sparkle", 3);
      await h.wait(2200);
      h.pose("sit");
      h.say("tap me for pets!", 3000);
      await h.wait(2500);
    });
    return;
  }
  const away = loaded.away;
  if (away < 5 * 60000) return;
  const extra = loaded.accidents
    ? " There was an accident while you were out."
    : "";
  announce(`${state.name} was home alone for ${formatDuration(away)}.${extra}`);
  if (state.asleep) return;
  if (state.needs.love > 40) {
    // At a time you usually visit, the pet was waiting for you at the door (NP-MEM-08).
    if (expected) view.place(places.door);
    const news = away >= HOUR ? awayNews(loaded.events) : null;
    brain.run("greet", async (h) => {
      h.wag(true);
      h.say("YOU'RE BACK!!!", 2400);
      for (const x of [30, 70, 50]) {
        await h.walkTo(x, true);
        h.burst("heart", 1);
      }
      h.pose("jump");
      h.eyes("happy");
      h.say(expected ? "I knew you'd come now!" : away > HOUR ? "I missed you SO much" : "I missed you!");
      await h.wait(2000);
      if (news) {
        h.pose("sit");
        h.say(news, 2400);
        await h.wait(2400);
      }
    });
  } else {
    brain.run("greet", async (h) => {
      h.pose("sulk");
      h.eyes("half");
      h.say("…oh. you're back.", 2400);
      await h.wait(2600);
      h.pose("sit");
      h.eyes(null);
      h.say("…I missed you though.", 2400);
      await h.wait(2400);
    });
  }
}

/* ---------- boot ---------- */

function boot() {
  for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
  // The pet's own face, in its fur color, for the Fur color row.
  $("color-icon").innerHTML = moodFace("happy");
  setupPwa($("app-button"));
  const careSheet = setupCareSheet(document.querySelector(".app"));
  setupTabs(document.querySelector(".app"), careSheet.onTab);
  setupSheets();
  // A tap in the room lowers the care sheet, so the room shows (NP-UI-15).
  $("stage").addEventListener("click", careSheet.lower);
  buildNeeds();
  buildSettings();
  setupPointer();
  for (const btn of document.querySelectorAll("[data-action]")) {
    btn.addEventListener("click", (e) => {
      actions[btn.dataset.action]();
      persist();
      // A tapped care action lowers the care sheet, so you see the pet do it (NP-UI-15). From the
      // keyboard (detail 0) it stays put, so the focused button doesn't slide out of view.
      if (e.detail > 0) careSheet.lower();
    });
  }
  const nameInput = $("pet-name");
  nameInput.addEventListener("input", () => {
    state.name = nameInput.value.trim().slice(0, 16) || "Pixel";
    render();
  });
  // Enter finishes renaming and puts the phone keyboard away.
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") nameInput.blur();
  });
  // Leaving the field hides its editing box, even with the mouse still over it (NP-INT-NAME-01):
  // the hover hint comes back once the pointer has moved off.
  nameInput.addEventListener("blur", () => {
    if (nameInput.matches(":hover")) nameInput.classList.add("left-hover");
  });
  nameInput.addEventListener("pointerleave", () => nameInput.classList.remove("left-hover"));
  nameInput.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") nameInput.classList.remove("left-hover");
  });
  nameInput.addEventListener("change", () => {
    persist();
    if (!state.asleep) view.say(`${state.name}? I love it!`);
  });
  $("adopt").addEventListener("click", () => {
    if (
      !confirm(
        `Say goodbye to ${state.name} and adopt a brand new pet? This can't be undone.`,
      )
    )
      return;
    resetting = true;
    forget();
    location.reload();
  });

  view.place(state.asleep ? places.bed : 50);
  view.setBall(state.ball.x, state.ball.z);
  if (state.asleep) {
    view.setPose("sleep");
    view.setEyes("closed");
  }
  render();

  let last = performance.now();
  const frame = (now) => {
    view.update(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!state.asleep) view.lookAt(pointer.clientX, pointer.clientY);
    brain.tick(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const events = decay(state, (now - lastTick) / 60000);
    lastTick = now;
    if (events.includes("accident")) onAccident();
    render();
    checkIdle();
    checkGrowth();
  }, 1000);
  setInterval(persist, 5000);
  window.addEventListener("pagehide", () => {
    creditWalk();
    persist();
  });
  // Remember the time apart, then learn when you visit (NP-MEM-01/05/07).
  let expected = false;
  if (!loaded.fresh) {
    for (let i = 0; i < loaded.accidents; i++) remember(state, "accident");
    missedYou(loaded.away);
    expected = isUsualTime(state);
  }
  noteVisit(state);
  persist();
  greet(expected);
  if (isNight() && !state.asleep && state.needs.energy < 60)
    setTimeout(() => view.say("*yawn* it's late…"), 6000);
}

boot();
