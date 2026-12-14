// The pet's inner life: personality, memories of what you did together, its diary,
// what it likes best, and when it expects you (SPEC §12, "Personality and memory").
// Pure functions over the saved state, so they can be tested on their own.

import { STAGES } from "./growth.js";

const DAY = 86400000;
const MIN = 60000;
/** Recent moments kept for thoughts and dreams. */
export const MAX_MOMENTS = 12;
/** Diary days kept, counting today. */
export const DIARY_DAYS = 7;
/** Days of visit history used to learn the owner's routine. */
export const ROUTINE_DAYS = 14;
/** Earlier days with a visit in the same hour that make it a usual time. */
export const USUAL_DAYS = 3;
/** Petting is remembered as a moment at most this often (every pet still counts in the diary). */
const PET_MOMENT_EVERY = 10 * MIN;

export const TRAITS = {
  playful: {
    name: "Playful",
    icon: "ball",
    blurb: "Lives for games.",
    weights: { bringBall: 2, zoomies: 1.6, chaseTail: 1.6 },
    lines: ["wanna play?", "*play bows*", "everything is a toy if you try"],
  },
  sleepy: {
    name: "Sleepy",
    icon: "moon",
    blurb: "Never says no to a nap.",
    weights: { nap: 1.6, stretch: 1.6 },
    lines: ["*yawns contentedly*", "is it nap o'clock?", "comfy floor…"],
  },
  foodie: {
    name: "Foodie",
    icon: "food",
    blurb: "Always thinking about the next meal.",
    weights: { eat: 1.5, begFood: 1.5, sniff: 1.5 },
    lines: ["is it snack time?", "*sniffs the air for food*", "I could eat"],
  },
  cuddly: {
    name: "Cuddly",
    icon: "heart",
    blurb: "Wants to be near you.",
    weights: { seekAttention: 1.6, lookAtYou: 2 },
    lines: ["can I sit with you?", "*leans on you*", "you're warm"],
  },
  curious: {
    name: "Curious",
    icon: "search",
    blurb: "Has to check everything out.",
    weights: { sniff: 2, window: 1.8, wander: 1.3 },
    lines: ["what's that over there?", "*investigates*", "what's behind the door?"],
  },
  chatty: {
    name: "Chatty",
    icon: "chat",
    blurb: "Always has something to say.",
    weights: { lookAtYou: 1.3 },
    lines: ["so anyway, about squirrels", "did you know I can count to… um…", "*tells you about its day*"],
  },
};
const TRAIT_IDS = Object.keys(TRAITS);

/** Things you do together that the pet can come to love most (NP-MEM-06). Pets don't count: they'd always win. */
export const FAVORITES = {
  fetch: { label: "Playing fetch", asks: ["ball? pleeease?", "*drops a pretend ball at your feet*"] },
  walk: { label: "Going for walks", asks: ["walk? pretty please?", "*stares at the door, then at you*"] },
  train: { label: "Learning tricks", asks: ["wanna practice tricks?", "*sits very nicely, hoping*"] },
  treat: { label: "Treats", asks: ["treat? just one?", "*looks at the treat jar*"] },
};
const FAVORITE_MIN = 3;

/** What a fresh moment makes the pet think about, and for how long (NP-MEM-02). */
const REMINISCE = {
  walk: [30, ["that walk was the best", "I can still smell the park", "when's the next walk?"]],
  fetch: [20, ["that ball… so good", "*thinks about the ball*"]],
  bath: [15, ["*still a little damp*", "I smell like flowers now"]],
  treat: [15, ["that treat… mmm", "*licks lips*"]],
  feed: [20, ["*happy belly*", "dinner was good"]],
  pet: [10, ["your hands are the best", "*still feels the pets*"]],
  learned: [60, null], // 'I know "{trick}" now!'
  alone: [30, ["don't go away so long, ok?", "I waited and waited"]],
  grew: [60, ["did you see how big I am?", "*admires own paws*"]],
  accident: [60, ["sorry about earlier…", "*avoids looking at that spot*"]],
};

/** What the pet dreams about, from the last 24 hours (NP-MEM-03). */
const DREAMS = {
  walk: ["tree", ["*runs in its sleep*… walk…", "mmm… so many smells…"]],
  fetch: ["ball", ["mmm… ball… get the ball…", "*paws twitch, chasing the ball*"]],
  treat: ["treat", ["*dreams of treats*", "mmm… one more…"]],
  bath: ["bath", ["nooo… not the bath… *whimper*"]],
  feed: ["food", ["*chews in its sleep*"]],
  pet: ["heart", ["*smiles in its sleep*"]],
  learned: ["star", null], // '*does a little "{trick}" in its sleep*'
  alone: ["door", ["*whimpers*… come back…"]],
};

const pickFrom = (arr, random) => arr[Math.floor(random() * arr.length)];
const pad = (n) => String(n).padStart(2, "0");

/** The owner's local calendar day, e.g. "2026-12-14". */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole calendar days from `key` to the day of `now` (0 = today, 1 = yesterday). */
export function daysAgo(key, now = Date.now()) {
  const [y, m, d] = String(key).split("-").map(Number);
  const then = new Date(y, m - 1, d);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((today - then) / DAY);
}

const validKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);

export function newMind(random = Math.random) {
  const first = TRAIT_IDS[Math.floor(random() * TRAIT_IDS.length)];
  const rest = TRAIT_IDS.filter((t) => t !== first);
  const second = rest[Math.floor(random() * rest.length)];
  return { traits: [first, second], moments: [], days: {}, visits: {}, clingyUntil: 0 };
}

/** Fill in or repair a saved mind. Saves from before v1.8 have none: the pet gets its traits now. */
export function normalizeMind(saved, random = Math.random) {
  const m = saved && typeof saved === "object" ? saved : {};
  let traits = Array.isArray(m.traits) ? [...new Set(m.traits.filter((t) => TRAITS[t]))].slice(0, 2) : [];
  if (traits.length < 2) {
    const fresh = newMind(random).traits;
    traits = [...traits, ...fresh.filter((t) => !traits.includes(t))].slice(0, 2);
  }
  const moments = Array.isArray(m.moments)
    ? m.moments.filter((x) => x && typeof x.k === "string" && Number.isFinite(x.t)).slice(0, MAX_MOMENTS)
    : [];
  const days = {};
  if (m.days && typeof m.days === "object")
    for (const [k, v] of Object.entries(m.days)) if (validKey(k) && v && typeof v === "object") days[k] = v;
  const visits = {};
  if (m.visits && typeof m.visits === "object")
    for (const [h, list] of Object.entries(m.visits))
      if (/^\d+$/.test(h) && +h < 24 && Array.isArray(list)) visits[h] = list.filter(validKey);
  return { traits, moments, days, visits, clingyUntil: Number(m.clingyUntil) || 0 };
}

/** Drop diary days, moments and visits that are too old to matter. */
export function prune(mind, now = Date.now()) {
  mind.moments = mind.moments.filter((x) => now - x.t < DIARY_DAYS * DAY).slice(0, MAX_MOMENTS);
  for (const k of Object.keys(mind.days)) if (daysAgo(k, now) >= DIARY_DAYS) delete mind.days[k];
  for (const [h, list] of Object.entries(mind.visits)) {
    mind.visits[h] = list.filter((k) => daysAgo(k, now) < ROUTINE_DAYS);
    if (!mind.visits[h].length) delete mind.visits[h];
  }
}

/**
 * Remember something that happened (NP-MEM-01): it's counted in today's diary, and kept as a recent
 * moment for thoughts and dreams. `detail` is a trick name for "learned", or hours for "alone".
 */
export function remember(s, kind, detail, now = Date.now()) {
  const mind = s.mind;
  const day = (mind.days[dayKey(now)] ||= {});
  if (kind === "learned") day.learned = [...(day.learned || []), detail];
  else if (kind === "grew") day.grew = detail;
  else if (kind === "alone") day.alone = Math.max(day.alone || 0, detail);
  else day[kind] = (day[kind] || 0) + 1;
  const lastPet = mind.moments.find((x) => x.k === "pet");
  if (kind !== "pet" || !lastPet || now - lastPet.t >= PET_MOMENT_EVERY) {
    const moment = { k: kind, t: now };
    if (detail != null) moment.d = detail;
    mind.moments.unshift(moment);
  }
  prune(mind, now);
}

/** How much a trait changes a behavior's weight (NP-PERS-02). */
export function traitWeight(s, behavior) {
  let w = 1;
  for (const t of s.mind.traits) w *= TRAITS[t]?.weights[behavior] ?? 1;
  return w;
}

export const hasTrait = (s, t) => s.mind.traits.includes(t);

/** Chance that an idle pet says what it's thinking (NP-PERS-03). */
export const thoughtChance = (s) => (hasTrait(s, "chatty") ? 0.8 : 0.5);

export function traitLine(s, random = Math.random) {
  return pickFrom(TRAITS[pickFrom(s.mind.traits, random)].lines, random);
}

/** A thought about something that just happened, or null (NP-MEM-02). */
export function reminisce(s, now = Date.now(), random = Math.random) {
  const options = s.mind.moments.filter((x) => REMINISCE[x.k] && now - x.t < REMINISCE[x.k][0] * MIN);
  if (!options.length) return null;
  const m = pickFrom(options, random);
  return m.k === "learned" ? `I know "${m.d}" now!` : pickFrom(REMINISCE[m.k][1], random);
}

/** A dream about something from the last 24 hours, or null (NP-MEM-03). */
export function dream(s, now = Date.now(), random = Math.random) {
  const options = s.mind.moments.filter((x) => DREAMS[x.k] && now - x.t < DAY);
  if (!options.length) return null;
  const m = pickFrom(options, random);
  const [icon, lines] = DREAMS[m.k];
  return { icon, line: m.k === "learned" ? `*does a little "${m.d}" in its sleep*` : pickFrom(lines, random) };
}

/** The thing you do together most over the diary's days, or null (NP-MEM-06). */
export function favorite(s) {
  const totals = { fetch: 0, walk: 0, train: 0, treat: 0 };
  for (const day of Object.values(s.mind.days)) {
    totals.fetch += day.fetch || 0;
    totals.walk += day.walk || 0;
    totals.train += (day.train || 0) + (day.show || 0);
    totals.treat += day.treat || 0;
  }
  let best = null;
  for (const [id, n] of Object.entries(totals)) if (n >= FAVORITE_MIN && (!best || n > totals[best])) best = id;
  return best && { id: best, ...FAVORITES[best] };
}

export function askForFavorite(s, random = Math.random) {
  const fav = favorite(s);
  return fav ? pickFrom(fav.asks, random) : null;
}

/** Count a visit in this hour of the day (NP-MEM-07). */
export function noteVisit(s, now = Date.now()) {
  const h = String(new Date(now).getHours());
  const key = dayKey(now);
  const list = (s.mind.visits[h] ||= []);
  if (!list.includes(key)) list.push(key);
  prune(s.mind, now);
}

/** Hours of the day the owner has visited on at least 3 earlier days of the last 14 (NP-MEM-07). */
export function usualHours(s, now = Date.now()) {
  const earlier = (k) => daysAgo(k, now) >= 1 && daysAgo(k, now) < ROUTINE_DAYS;
  return Object.entries(s.mind.visits)
    .filter(([, list]) => list.filter(earlier).length >= USUAL_DAYS)
    .map(([h]) => +h)
    .sort((a, b) => a - b);
}

export const isUsualTime = (s, now = Date.now()) => usualHours(s, now).includes(new Date(now).getHours());

export const formatHour = (h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

export function joinList(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const times = (n, one, many) => (n === 1 ? one : many.replace("{n}", n));

/** One diary day as sentences, in the pet's voice (NP-PROF-05). */
export function diaryLines(day) {
  const out = [];
  const n = (k) => day[k] || 0;
  const alone = Math.floor(n("alone"));
  if (alone >= 48) out.push(`I waited for you for ${Math.floor(alone / 24)} days.`);
  else if (alone >= 1) out.push(times(alone, "I waited for you for 1 hour.", "I waited for you for {n} hours."));
  if (n("feed")) out.push(times(n("feed"), "You filled my food bowl.", "You filled my food bowl {n} times."));
  if (n("water")) out.push(times(n("water"), "You gave me fresh water.", "You gave me fresh water {n} times."));
  if (n("treat")) out.push(times(n("treat"), "I got a treat!", "I got {n} treats!"));
  if (n("tummy")) out.push("Too many treats. My tummy hurt.");
  if (n("fetch")) out.push(times(n("fetch"), "We played fetch!", "We played fetch {n} times!"));
  if (n("walk")) out.push(times(n("walk"), "We went for a walk!", "We went for {n} walks!"));
  if (n("bath")) out.push("I had a bath. Now I'm fluffy.");
  if (n("train")) out.push("We practiced tricks.");
  if (Array.isArray(day.learned) && day.learned.length) out.push(`I learned ${joinList(day.learned.map((t) => `"${t}"`))}!`);
  if (n("show")) out.push("I showed off my tricks.");
  if (n("pet")) out.push(times(n("pet"), "You pet me.", "You pet me {n} times."));
  if (n("accident")) out.push(times(n("accident"), "I had an accident. Sorry.", "I had {n} accidents. Sorry."));
  if (n("clean")) out.push("You cleaned up after me.");
  const grew = STAGES.find((x) => x.id === day.grew);
  if (grew?.diary) out.push(grew.diary);
  return out;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The last 3 diary days that have something in them, newest first (NP-PROF-05). */
export function diary(s, now = Date.now()) {
  return Object.keys(s.mind.days)
    .filter((k) => daysAgo(k, now) >= 0 && daysAgo(k, now) < DIARY_DAYS)
    .sort()
    .reverse()
    .map((k) => {
      const ago = daysAgo(k, now);
      const [y, m, d] = k.split("-").map(Number);
      const label = ago === 0 ? "Today" : ago === 1 ? "Yesterday" : WEEKDAYS[new Date(y, m - 1, d).getDay()];
      return { key: k, label, lines: diaryLines(s.mind.days[k]) };
    })
    .filter((d) => d.lines.length)
    .slice(0, 3);
}
