import { bladderFor } from "./growth.js";

export const NEEDS = [
  "hunger",
  "thirst",
  "love",
  "fun",
  "energy",
  "hygiene",
  "bladder",
];

export const NEED_META = {
  hunger: { label: "Food", icon: "food" },
  thirst: { label: "Water", icon: "water" },
  love: { label: "Love", icon: "heart" },
  fun: { label: "Fun", icon: "ball" },
  energy: { label: "Energy", icon: "bolt" },
  hygiene: { label: "Clean", icon: "bubbles" },
  bladder: { label: "Potty", icon: "tree" },
};

/** Points lost per real minute while awake. */
const DECAY = {
  hunger: 0.35,
  thirst: 0.45,
  love: 0.3,
  fun: 0.4,
  energy: 0.22,
  hygiene: 0.08,
  bladder: 0.32,
};

export const TRICKS = [
  { id: "sit", name: "Sit", pose: "sit" },
  { id: "paw", name: "Paw", pose: "paw" },
  { id: "spin", name: "Spin", pose: "spin" },
  { id: "highfive", name: "High five", pose: "highfive" },
  { id: "roll", name: "Roll over", pose: "roll" },
  { id: "dead", name: "Play dead", pose: "dead" },
];

export const MAX_MESSES = 4;
/** Messes land on open floor between the bed and the bowls, never on top of each other. */
export const MESS_MIN = 22;
export const MESS_MAX = 58;
export const MESS_GAP = 9;
const MESS_SLOTS = [23, 34.33, 45.67, 57]; // 11.33 apart; ±1 jitter keeps them ≥ 9 apart and inside 22–58

export function messSpot(messes, random = Math.random) {
  const jitter = () => (random() - 0.5) * 2;
  const free = MESS_SLOTS.map((x) => x + jitter()).filter((x) =>
    messes.every((m) => Math.abs(m.x - x) >= MESS_GAP),
  );
  if (free.length) return free[Math.floor(random() * free.length)];
  return MESS_MIN + random() * (MESS_MAX - MESS_MIN);
}

export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function clampNeeds(s) {
  for (const k of NEEDS) s.needs[k] = clamp(Number(s.needs[k]) || 0);
}

/**
 * Advance needs by `minutes` (scaled by `rate`). Mutates state; returns a list of event names.
 * `now` is the moment being simulated, for the pet's age (puppies need the potty sooner, NP-GROW-03).
 */
export function decay(s, minutes, rate = 1, now = Date.now()) {
  if (!(minutes > 0)) return [];
  const m = minutes * rate;
  const n = s.needs;
  const events = [];
  const slow = s.asleep ? 0.4 : 1;
  n.hunger -= DECAY.hunger * m * slow;
  n.thirst -= DECAY.thirst * m * slow;
  n.love -= DECAY.love * m * slow;
  n.fun -= DECAY.fun * m * slow;
  n.energy += s.asleep ? 1.5 * m : -DECAY.energy * m;
  n.hygiene -= (DECAY.hygiene + 0.12 * s.messes.length) * m;
  n.bladder -= DECAY.bladder * bladderFor(s.born, now) * m * slow;
  if (n.bladder <= 0) {
    n.bladder = 75;
    n.hygiene -= 12;
    n.love -= 5;
    if (s.messes.length < MAX_MESSES)
      s.messes.push({
        id: Date.now() + Math.random(),
        x: messSpot(s.messes),
      });
    s.stats.accidents++;
    events.push("accident");
  }
  clampNeeds(s);
  return events;
}

/** Moods; the mood chip shows the pet's face with each one's expression (moodFace in icons.js). */
const MOODS = {
  asleep: { label: "Sleeping", tone: "ok" },
  tummy: { label: "Tummy ache", tone: "bad" },
  hungry: { label: "Hungry", tone: "bad" },
  thirsty: { label: "Thirsty", tone: "bad" },
  potty: { label: "Needs to go out", tone: "bad" },
  sleepy: { label: "Sleepy", tone: "ok" },
  lonely: { label: "Lonely", tone: "bad" },
  bored: { label: "Bored", tone: "ok" },
  stinky: { label: "Stinky", tone: "ok" },
  ecstatic: { label: "Over the moon", tone: "great" },
  happy: { label: "Happy", tone: "good" },
  content: { label: "Content", tone: "good" },
  sad: { label: "Sad", tone: "bad" },
};

const URGENT = [
  ["hunger", 22, "hungry"],
  ["thirst", 22, "thirsty"],
  ["bladder", 18, "potty"],
  ["energy", 15, "sleepy"],
  ["love", 22, "lonely"],
  ["fun", 22, "bored"],
  ["hygiene", 18, "stinky"],
];

export function mood(s) {
  const pick = (key) => ({ key, ...MOODS[key] });
  if (s.asleep) return pick("asleep");
  if (Date.now() < s.tummyUntil) return pick("tummy");
  for (const [need, limit, key] of URGENT)
    if (s.needs[need] < limit) return pick(key);
  const avg = NEEDS.reduce((sum, k) => sum + s.needs[k], 0) / NEEDS.length;
  if (avg > 82) return pick("ecstatic");
  if (avg > 64) return pick("happy");
  if (avg > 45) return pick("content");
  return pick("sad");
}

const BOND_LEVELS = [
  [0, "New friend"],
  [15, "Pal"],
  [50, "Buddy"],
  [120, "Best friend"],
  [250, "Soulmate"],
  [500, "Forever pup"],
];

export function bondInfo(bond) {
  let level = 0;
  BOND_LEVELS.forEach(([min], i) => {
    if (bond >= min) level = i;
  });
  return { level, title: BOND_LEVELS[level][1], max: BOND_LEVELS.length - 1 };
}
