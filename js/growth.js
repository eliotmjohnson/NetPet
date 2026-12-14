// Growing up (SPEC §12, "Growing up"): the pet's life stage comes from its age, and it grows
// gradually: size and proportions change a little every day, not in jumps.

const DAY = 86400000;

/** Life stages, in order. `from` is the first day of age (whole days since adoption) in the stage. */
export const STAGES = [
  {
    id: "puppy",
    name: "Puppy",
    from: 0,
    weights: { zoomies: 1.5, chaseTail: 1.5, nap: 1.3 },
    lines: ["*tiny yip*", "everything is so BIG", "*pounces on nothing*"],
    grewUp: null,
    diary: null,
  },
  {
    id: "young",
    name: "Young",
    from: 3,
    weights: { zoomies: 1.3 },
    lines: ["I'm getting so big!", "*bounces*", "I can almost reach the bed"],
    grewUp: "look how big I'm getting!",
    diary: "I grew up a little! I'm not a tiny puppy anymore.",
  },
  {
    id: "adult",
    name: "Adult",
    from: 14,
    weights: {},
    lines: ["*sits like a grown-up*", "I'm a big dog now"],
    grewUp: "I'm all grown up now!",
    diary: "I'm all grown up now!",
  },
  {
    id: "senior",
    name: "Senior",
    from: 90,
    weights: { nap: 1.5, stretch: 1.5, zoomies: 0.4, chaseTail: 0.5 },
    lines: ["*creaky stretch*", "back in my day…", "I've seen a lot of squirrels"],
    grewUp: "I'm a wise old pup now",
    diary: "I'm a senior now. Wise and fluffy.",
  },
];

/** Days the pet grows for: from puppy proportions on day 0 to adult ones on this day. */
export const GROWN_AT = 14;
/** Seniors go gray around the muzzle over this many days. */
const GRAYING_DAYS = 30;
/** Seniors walk and run at this fraction of the usual speed. */
export const SENIOR_SPEED = 0.8;
/** Puppies need the potty sooner: bladder drains this much faster. */
export const PUPPY_BLADDER = 1.25;

/** Age in days (fractional) since adoption. */
export function ageDays(born, now = Date.now()) {
  const days = (now - born) / DAY;
  return days > 0 ? days : 0; // also for a missing or broken birth time
}

export function stageOf(born, now = Date.now()) {
  const days = Math.floor(ageDays(born, now));
  let stage = STAGES[0];
  for (const s of STAGES) if (days >= s.from) stage = s;
  return stage;
}

/** The next stage and whole days until it, or null for a senior. */
export function nextStage(born, now = Date.now()) {
  const i = STAGES.indexOf(stageOf(born, now));
  const next = STAGES[i + 1];
  if (!next) return null;
  return { stage: next, inDays: Math.max(1, next.from - Math.floor(ageDays(born, now))) };
}

/**
 * How the pet looks at this age (NP-GROW-02): overall size, ear and eye size relative to the body, and
 * how gray its muzzle is (0–1). Growth is linear from day 0 to day 14, graying from day 90 to day 120.
 */
export function looks(born, now = Date.now()) {
  const age = ageDays(born, now);
  const g = Math.min(1, age / GROWN_AT);
  const senior = STAGES.at(-1).from;
  return {
    size: 0.72 + 0.28 * g,
    ears: 1.25 - 0.25 * g,
    eyes: 1.2 - 0.2 * g,
    gray: Math.max(0, Math.min(1, (age - senior) / GRAYING_DAYS)),
  };
}

/** How much the life stage changes a behavior's weight (NP-GROW-03). Tumbling is for puppies only. */
export function stageWeight(s, behavior, now = Date.now()) {
  const stage = stageOf(s.born, now);
  if (behavior === "tumble") return stage.id === "puppy" ? 1 : 0;
  return stage.weights[behavior] ?? 1;
}

/** Walking and running speed for this age (NP-GROW-03). */
export const speedFor = (born, now = Date.now()) => (stageOf(born, now).id === "senior" ? SENIOR_SPEED : 1);

/** Bladder drain multiplier for this age (NP-GROW-03). */
export const bladderFor = (born, now = Date.now()) => (stageOf(born, now).id === "puppy" ? PUPPY_BLADDER : 1);
