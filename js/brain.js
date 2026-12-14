import { mood, TRICKS } from "./needs.js";
import { messZ } from "./pet-view.js";
import { traitWeight, hasTrait, thoughtChance, traitLine, reminisce, dream, askForFavorite } from "./mind.js";
import { stageOf, stageWeight, speedFor } from "./growth.js";

const CANCEL = Symbol("cancel");
const SLEEP_BEHAVIORS = new Set(["sleep", "nap"]);

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
/** Time of day from the owner's clock: dawn 6–8, day 8–18, dusk 18–20, night 20–6. */
export function skyPhase(h = new Date().getHours()) {
  if (h >= 6 && h < 8) return "dawn";
  if (h >= 8 && h < 18) return "day";
  if (h >= 18 && h < 20) return "dusk";
  return "night";
}
export const isNight = () => skyPhase() === "night";

const THOUGHTS = {
  ecstatic: [
    "life is GREAT",
    "I love it here!!",
    "*happy wiggle*",
    "best day ever",
    "you are the best human",
  ],
  happy: [
    "*wags*",
    "la la la",
    "you're my favorite",
    "*hums a little song*",
    ":)",
  ],
  content: [
    "…",
    "*looks around*",
    "hm.",
    "*sits nicely*",
    "what are you doing?",
  ],
  hungry: ["is it dinner?", "*tummy rumbles*", "food? FOOD?"],
  thirsty: ["so thirsty…", "*pants*", "water pls"],
  potty: ["gotta go… gotta go…", "*dances by the door*"],
  sleepy: ["*yawn*", "so sleepy…", "*eyes droop*"],
  lonely: ["pet me?", "do you still like me?", "*whimper*"],
  bored: ["bored…", "play with me?", "*sigh*"],
  stinky: ["*scratch scratch*", "do I smell?"],
  sad: ["*sigh*", "…", "*sad tail*"],
  tummy: ["ugh…", "my tummy…"],
  asleep: ["zzz"],
};

export const thought = (s) => pick(THOUGHTS[mood(s).key] || THOUGHTS.content);

/**
 * What an idle pet thinks out loud (NP-MEM-02, NP-PERS-03, NP-GROW-04, NP-MEM-06): unless its mood is bad,
 * sometimes something that just happened; when happy, sometimes something in character; unless its mood
 * is bad, sometimes something about its age; when bored, sometimes a request for its favorite thing;
 * otherwise a thought that matches its mood.
 */
export function idleThought(s) {
  const m = mood(s);
  if (m.tone !== "bad" && Math.random() < 0.4) {
    const r = reminisce(s);
    if (r) return r;
  }
  if ((m.tone === "great" || m.tone === "good") && Math.random() < 0.3) return traitLine(s);
  if (m.tone !== "bad" && Math.random() < 0.2) return pick(stageOf(s.born).lines);
  if (m.key === "bored" && Math.random() < 0.5) {
    const ask = askForFavorite(s);
    if (ask) return ask;
  }
  return thought(s);
}

/** Below this love the pet comes to ask for pets; Cuddly pets ask sooner (NP-PERS-02). */
const attentionBelow = (s) => (hasTrait(s, "cuddly") ? 65 : 50);

/** Runs one behavior at a time; any new behavior cancels the current one. */
export class Brain {
  constructor(ctx) {
    this.ctx = ctx;
    this.token = null;
    this.current = null;
    this.locked = false;
    this.recent = [];
    this.nextAt = performance.now() + 2500;
  }

  run(name, fn, { force = false } = {}) {
    if (this.locked && !force) return Promise.resolve(false);
    if (this.token) this.token.cancelled = true;
    const token = { cancelled: false };
    this.token = token;
    this.current = name;
    const { view, state } = this.ctx;
    if (state.asleep && !SLEEP_BEHAVIORS.has(name)) {
      state.asleep = false;
      if (state.lightsOff) {
        state.lightsOff = false;
        this.ctx.onLightsAutoOn?.();
      }
      this.ctx.render();
    }
    if (view.holding) view.hold(false);
    view.stop();
    view.setEyes(null);
    view.setWagFast(false);
    view.setPose("idle");
    const h = this.helpers(token);
    return (async () => {
      try {
        await fn(h);
      } catch (e) {
        if (e !== CANCEL) console.error(e);
      }
      if (this.token === token) {
        this.token = null;
        this.current = null;
        this.settle();
        this.nextAt = performance.now() + rand(900, 3200);
      }
      return true;
    })();
  }

  runBehavior(name) {
    const b = BEHAVIORS.find((x) => x.name === name);
    return this.run(name, (h) => b.run(h, this.ctx));
  }

  settle() {
    const { view, state } = this.ctx;
    view.setPose(state.asleep ? "sleep" : "idle");
    view.setEyes(state.asleep ? "closed" : null);
    view.setWagFast(false);
  }

  helpers(token) {
    const { view } = this.ctx;
    const check = () => {
      if (token.cancelled) throw CANCEL;
    };
    return {
      check,
      wait: async (ms) => {
        check();
        await new Promise((r) => setTimeout(r, ms));
        check();
      },
      walkTo: async (x, run = false, z) => {
        check();
        view.setPose("idle");
        // Seniors take it slower (NP-GROW-03).
        view.moveTo(x, (run ? 44 : 18) * speedFor(this.ctx.state.born), z);
        while (!view.arrived()) {
          await new Promise((r) => setTimeout(r, 50));
          check();
        }
      },
      pose: (p) => (check(), view.setPose(p)),
      eyes: (e) => (check(), view.setEyes(e)),
      say: (t, ms) => (check(), view.say(t, ms)),
      burst: (e, n, s) => (check(), view.burst(e, n, s)),
      face: (x, z) => (check(), view.faceToward(x, z)),
      wag: (on) => (check(), view.setWagFast(on)),
      hold: (on) => {
        check();
        view.hold(on);
      },
      change: (d) => (check(), this.ctx.change(d)),
    };
  }

  tick(now) {
    if (this.token || this.locked || now < this.nextAt) return;
    const s = this.ctx.state;
    if (s.asleep) {
      this.run("sleep", (h) => sleepCycle(h, this.ctx));
      return;
    }
    const options = BEHAVIORS.map((b) => ({
      b,
      w:
        Math.max(0, b.weight(s, this.ctx)) *
        traitWeight(s, b.name) *
        stageWeight(s, b.name) *
        (this.recent.includes(b.name) ? 0.35 : 1),
    })).filter((o) => o.w > 0);
    let roll = Math.random() * options.reduce((sum, o) => sum + o.w, 0);
    const chosen = options.find((o) => (roll -= o.w) <= 0) || options[0];
    this.recent = [chosen.b.name, ...this.recent].slice(0, 3);
    this.runBehavior(chosen.b.name);
  }
}

export async function sleepCycle(h, ctx) {
  const s = ctx.state;
  if (!s.asleep && !ctx.view.isAt("bed")) {
    h.say(pick(["*yawn*", "sleepy…", "nap time…"]));
    await h.walkTo(ctx.places.bed);
  }
  s.asleep = true;
  ctx.render();
  h.pose("sleep");
  h.eyes("closed");
  while (s.needs.energy < 96 || s.lightsOff) {
    await h.wait(2600);
    h.burst("zzz", 1, 10);
    if (Math.random() < 0.12) {
      // Half the time it dreams about something from today (NP-MEM-03).
      const d = Math.random() < 0.5 && dream(s);
      if (d) {
        h.burst(d.icon, 1, 10);
        h.say(d.line, 2200);
        continue;
      }
      h.say(
        pick([
          "zzz…",
          "*snore*",
          "*dreams of bacon*",
          "*twitches paws*",
          "mmm… squirrel…",
        ]),
        2200,
      );
    }
  }
  s.asleep = false;
  ctx.render();
  h.eyes("half");
  h.pose("stretch");
  h.say("*big stretch* good nap!");
  await h.wait(1400);
}

async function beg(h, x, lines) {
  await h.walkTo(x);
  h.pose("beg");
  h.say(pick(lines), 3000);
  await h.wait(3000);
}

async function eatFrom(
  h,
  ctx,
  { bowl, place, need, amount, lines, done, burst },
) {
  const s = ctx.state;
  if (s.needs[need] < 40) h.say(need === "hunger" ? "FOOD!!" : "WATER!!");
  await h.walkTo(ctx.places[place], s.needs[need] < 40);
  h.pose("eat");
  while (s[bowl] > 0 && s.needs[need] < 92) {
    await h.wait(1400);
    s[bowl]--;
    h.change({ [need]: amount, love: 1 });
    h.burst(burst, 1, 8);
    if (Math.random() < 0.5) h.say(pick(lines), 1400);
  }
  h.pose("sit");
  h.eyes("happy");
  h.say(pick(done));
  await h.wait(1500);
}

export const BEHAVIORS = [
  {
    name: "idle",
    weight: () => 3,
    run: async (h, ctx) => {
      h.pose("sit");
      if (Math.random() < thoughtChance(ctx.state)) h.say(idleThought(ctx.state));
      await h.wait(rand(2000, 4500));
    },
  },
  {
    name: "wander",
    weight: (s) => (s.needs.energy < 15 ? 0 : 2 + s.needs.energy / 40),
    run: async (h) => {
      await h.walkTo(rand(8, 90));
      h.pose("sit");
      await h.wait(rand(600, 1500));
    },
  },
  {
    name: "sniff",
    weight: () => 1,
    run: async (h) => {
      await h.walkTo(rand(10, 88));
      h.pose("sniff");
      h.say("*sniff sniff*");
      await h.wait(2000);
      if (Math.random() < 0.4) {
        h.say(pick(["smells like… snacks?", "hm. interesting.", "a crumb!!"]));
        await h.wait(1500);
      }
    },
  },
  {
    name: "chaseTail",
    weight: (s) => (s.needs.fun > 35 && s.needs.energy > 40 ? 1 : 0),
    run: async (h) => {
      h.say("!! a tail !!");
      h.pose("chase");
      await h.wait(2200);
      h.pose("sit");
      h.say(pick(["almost had it", "it got away…", "one day, tail. one day."]));
      await h.wait(1500);
    },
  },
  {
    name: "zoomies",
    weight: (s) =>
      s.needs.energy < 55 ? 0 : { ecstatic: 2, happy: 0.7 }[mood(s).key] || 0,
    run: async (h) => {
      h.say("ZOOMIES!!!");
      h.wag(true);
      for (const x of [6, 92, 12, 86, 50]) {
        await h.walkTo(x, true);
        h.burst("sparkle", 1);
      }
      h.change({ energy: -3, fun: 4 });
      h.pose("sit");
      h.eyes("happy");
      await h.wait(1200);
    },
  },
  {
    name: "nap",
    weight: (s) => {
      const e = s.needs.energy;
      let w = e < 35 ? (35 - e) / 3 : 0;
      if (isNight() && e < 75) w += 1.5;
      if (s.lightsOff && e < 92) w += 8;
      return w;
    },
    run: (h, ctx) => sleepCycle(h, ctx),
  },
  {
    name: "eat",
    weight: (s) =>
      s.food > 0 && s.needs.hunger < 75 ? (s.needs.hunger < 40 ? 25 : 8) : 0,
    run: (h, ctx) =>
      eatFrom(h, ctx, {
        bowl: "food",
        place: "food",
        need: "hunger",
        amount: 28,
        burst: "food",
        lines: ["nom nom", "*crunch crunch*", "mmm!!"],
        done: ["*happy belly*", "that was yummy!", "*licks lips*"],
      }),
  },
  {
    name: "drink",
    weight: (s) =>
      s.water > 0 && s.needs.thirst < 75 ? (s.needs.thirst < 40 ? 25 : 8) : 0,
    run: (h, ctx) =>
      eatFrom(h, ctx, {
        bowl: "water",
        place: "water",
        need: "thirst",
        amount: 35,
        burst: "water",
        lines: ["*lap lap lap*", "*slurp*"],
        done: ["ahh, refreshing", "*drippy chin*"],
      }),
  },
  {
    name: "begFood",
    weight: (s) =>
      s.food === 0 && s.needs.hunger < 40 ? 4 + (40 - s.needs.hunger) / 5 : 0,
    run: (h, ctx) =>
      beg(h, ctx.places.food, [
        "food? FOOD?",
        "*stares at empty bowl*",
        "my bowl is empty…",
      ]),
  },
  {
    name: "begWater",
    weight: (s) =>
      s.water === 0 && s.needs.thirst < 40 ? 4 + (40 - s.needs.thirst) / 5 : 0,
    run: (h, ctx) =>
      beg(h, ctx.places.water, [
        "water bowl is dry!",
        "*licks empty bowl*",
        "so thirsty…",
      ]),
  },
  {
    name: "potty",
    weight: (s) => (s.needs.bladder < 30 ? 5 + (30 - s.needs.bladder) / 3 : 0),
    run: (h, ctx) =>
      beg(h, ctx.places.door, [
        "gotta go out!",
        "*scratches at the door*",
        "walk? WALK? please?",
      ]),
  },
  {
    name: "seekAttention",
    weight: (s) => {
      const below = attentionBelow(s);
      return s.needs.love < below ? 1 + (below - s.needs.love) / 6 : 0;
    },
    run: async (h, ctx) => {
      await h.walkTo(ctx.cursorX() ?? 50, false, ctx.cursorZ());
      h.face(ctx.cursorX(), ctx.cursorZ());
      h.pose("beg");
      h.eyes("wide");
      const ask = Math.random() < 0.5 && askForFavorite(ctx.state);
      h.say(ask || pick(["pet me?", "*nudges you*", "notice me!", "hi. hi. hi. hi."]));
      await h.wait(2600);
    },
  },
  {
    name: "bringBall",
    weight: (s, ctx) =>
      !ctx.view.holding && !ctx.view.grabbed && s.needs.fun < 65 && s.needs.energy > 30 ? 1.8 : 0,
    run: async (h, ctx) => {
      await h.walkTo(ctx.view.ballX, true, ctx.view.ballZ);
      h.hold(true);
      h.say("!");
      await h.walkTo(ctx.cursorX() ?? 50, false, ctx.cursorZ() ?? 2.4);
      h.hold(false);
      h.pose("beg");
      h.wag(true);
      h.say(
        pick([
          "throw it! throw it!",
          "*drops ball at your feet*",
          "ball? ball!",
        ]),
      );
      await h.wait(2600);
    },
  },
  {
    name: "window",
    weight: () => 1.2,
    run: async (h, ctx) => {
      await h.walkTo(ctx.places.window);
      h.pose("sit");
      const night = isNight();
      h.say(
        pick(
          night
            ? ["*stares at the moon*", "the stars are pretty", "awoo?"]
            : ["bird!?", "*watches clouds*", "SQUIRREL!!!"],
        ),
      );
      await h.wait(2200);
      if (Math.random() < 0.35) {
        h.pose("bark");
        h.say("WOOF!", 1200);
        await h.wait(1100);
      }
    },
  },
  {
    name: "stretch",
    weight: (s) => (s.needs.energy < 50 ? 1.5 : 0.7),
    run: async (h) => {
      h.pose("stretch");
      h.say(pick(["*streeetch*", "*yaaawn*"]));
      await h.wait(1500);
    },
  },
  {
    name: "showTrick",
    weight: (s) =>
      s.learned.length && ["great", "good"].includes(mood(s).tone) ? 0.8 : 0,
    run: async (h, ctx) => {
      const id = pick(ctx.state.learned);
      const t = TRICKS.find((x) => x.id === id);
      h.say(`look! I can ${t.name.toLowerCase()}!`);
      h.pose(t.pose);
      if (t.pose === "dead") h.eyes("closed");
      await h.wait(1800);
      h.burst("star", 2);
    },
  },
  {
    name: "sulk",
    weight: (s) => (["sad", "lonely", "bored"].includes(mood(s).key) ? 1.5 : 0),
    run: async (h) => {
      await h.walkTo(5);
      h.pose("sulk");
      h.eyes("half");
      h.say(pick(["*sigh*", "nobody plays with me…", "…"]), 3000);
      await h.wait(4000);
    },
  },
  {
    name: "scratch",
    weight: (s) => (s.needs.hygiene < 35 ? 2.5 : 0),
    run: async (h) => {
      h.pose("shake");
      h.say(pick(["*scratch scratch*", "itchy…", "I could use a bath"]));
      await h.wait(2000);
    },
  },
  {
    name: "tummy",
    weight: (s) => (Date.now() < s.tummyUntil ? 4 : 0),
    run: async (h) => {
      h.pose("sulk");
      h.eyes("half");
      h.say("ugh… too many treats");
      await h.wait(3000);
    },
  },
  {
    name: "sniffMess",
    weight: (s) => s.messes.length * 0.6,
    run: async (h, ctx) => {
      const mess = ctx.state.messes[0];
      if (mess) {
        await h.walkTo(mess.x, false, messZ(mess.id) + 0.75);
        h.face(mess.x, messZ(mess.id));
      }
      h.pose("sniff");
      h.say(
        pick([
          "that wasn't me…",
          "*looks away innocently*",
          "someone should clean that",
        ]),
      );
      await h.wait(2200);
    },
  },
  {
    name: "tumble",
    // Puppies only: stageWeight makes this 0 at any other age (NP-GROW-03).
    weight: (s) => (s.needs.energy >= 15 ? 1 : 0),
    run: async (h) => {
      await h.walkTo(rand(15, 85), true);
      h.pose("roll");
      h.eyes("wide");
      h.say("*trips over own paws*", 1800);
      await h.wait(1300);
      h.pose("sit");
      h.eyes("happy");
      h.say(pick(["I'm ok!", "meant to do that", "*shakes it off*"]));
      await h.wait(1400);
    },
  },
  {
    name: "followYou",
    weight: (s) => (Date.now() < s.mind.clingyUntil ? 4 : 0),
    run: async (h, ctx) => {
      await h.walkTo(ctx.cursorX() ?? 50, false, ctx.cursorZ() ?? 2.4);
      h.face(null);
      h.pose("sit");
      h.wag(true);
      h.say(pick(["don't leave again, ok?", "*stays close to you*", "I'll stay right here"]));
      await h.wait(3000);
    },
  },
  {
    name: "lookAtYou",
    weight: () => 1.2,
    run: async (h, ctx) => {
      h.pose("sit");
      h.face(ctx.cursorX(), ctx.cursorZ());
      const love = ctx.state.needs.love;
      h.say(
        pick(
          love > 70
            ? ["I like you", "hi :)", "*tilts head*", "*happy sigh*"]
            : ["?", "*tilts head*", "hi"],
        ),
      );
      if (love > 70) h.burst("heart", 1);
      await h.wait(2500);
    },
  },
];
