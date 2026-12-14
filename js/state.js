import { decay, clampNeeds, MAX_MESSES } from "./needs.js";
import { newMind, normalizeMind } from "./mind.js";
import { STAGES, stageOf } from "./growth.js";

const KEY = "netpet:v1";
const MAX_CATCH_UP_MINUTES = 3 * 24 * 60;
/** Needs drain at half speed while the page is closed, so a day away is sad but recoverable. */
const OFFLINE_RATE = 0.5;

export const COLORS = {
  peach: "#ffc8a8",
  mint: "#b8ead0",
  lavender: "#d6c8f5",
  butter: "#ffe7a3",
  sky: "#bfe0ff",
  bubblegum: "#ffc4dc",
};

export function newPet() {
  const now = Date.now();
  return {
    version: 1,
    name: "Pixel",
    color: "peach",
    born: now,
    lastSeen: now,
    needs: {
      hunger: 75,
      thirst: 75,
      love: 60,
      fun: 70,
      energy: 85,
      hygiene: 95,
      bladder: 90,
    },
    bond: 0,
    stats: {
      feeds: 0,
      waters: 0,
      treats: 0,
      pets: 0,
      plays: 0,
      walks: 0,
      baths: 0,
      lessons: 0,
      shows: 0,
      accidents: 0,
    },
    tricks: {},
    learned: [],
    asleep: false,
    lightsOff: false,
    food: 0,
    water: 0,
    messes: [],
    treatTimes: [],
    tummyUntil: 0,
    ball: { x: 36, z: 1.6 },
    mind: newMind(),
    stage: "puppy",
  };
}

function merge(base, saved) {
  const s = { ...base, ...saved };
  s.needs = { ...base.needs, ...(saved.needs || {}) };
  s.stats = { ...base.stats, ...(saved.stats || {}) };
  s.tricks = { ...(saved.tricks || {}) };
  s.learned = Array.isArray(saved.learned) ? saved.learned : [];
  s.messes = Array.isArray(saved.messes)
    ? saved.messes.slice(0, MAX_MESSES)
    : [];
  s.treatTimes = Array.isArray(saved.treatTimes) ? saved.treatTimes : [];
  s.ball = { ...base.ball, ...(saved.ball || {}) };
  s.mind = normalizeMind(saved.mind);
  // A pet from before v1.9 is already the age it is: no "I grew up!" for stages it reached back then.
  if (!STAGES.some((x) => x.id === saved.stage)) s.stage = stageOf(s.born).id;
  clampNeeds(s);
  return s;
}

/**
 * Simulate the time the page was closed, one minute at a time. Returns what happened, for the
 * greeting: "accident", and the first time the pet "slept", "ate" or "drank" from a bowl.
 */
export function catchUp(s, ms, now = Date.now()) {
  let minutes = Math.min(ms / 60000, MAX_CATCH_UP_MINUTES);
  let at = now - minutes * 60000; // the moment being simulated, so the pet ages on the way
  const events = [];
  const once = (e) => events.includes(e) || events.push(e);
  while (minutes > 0) {
    const step = Math.min(1, minutes);
    if (!s.asleep && s.needs.energy < 20) s.asleep = true;
    if (s.asleep) once("slept");
    if (s.asleep && s.needs.energy >= 96 && !s.lightsOff) s.asleep = false;
    if (!s.asleep && s.needs.hunger < 50 && s.food > 0) {
      s.food--;
      s.needs.hunger += 28;
      once("ate");
    }
    if (!s.asleep && s.needs.thirst < 50 && s.water > 0) {
      s.water--;
      s.needs.thirst += 35;
      once("drank");
    }
    at += step * 60000;
    events.push(...decay(s, step, OFFLINE_RATE, at));
    minutes -= step;
  }
  return events;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { state: newPet(), fresh: true, away: 0 };
    const state = merge(newPet(), JSON.parse(raw));
    const away = Math.max(0, Date.now() - state.lastSeen);
    const events = catchUp(state, away);
    return {
      state,
      fresh: false,
      away,
      events,
      accidents: events.filter((e) => e === "accident").length,
    };
  } catch {
    return { state: newPet(), fresh: true, away: 0 };
  }
}

export function save(s) {
  s.lastSeen = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage may be unavailable (private mode); the pet still works for this visit */
  }
}

export function forget() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
