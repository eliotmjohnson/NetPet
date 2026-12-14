// Net Pet's own icon set (SPEC §4, NP-UI-12): one style for every icon in the app, drawn as inline SVG on a
// 24-unit grid with rounded ink outlines and the app's pastel fills. No emoji anywhere in the interface.

const INK = "#4a3a48";
const PINK = "#ff9fb7";
const YELLOW = "#ffd23f";
const BLUE = "#8fd0ff";
const GREEN = "#8fd6a8";
const BROWN = "#c98b62";
const LAVENDER = "#c9b6f2";
const CREAM = "#fff3e0";

/** A compound shape with one clean outline: the shapes drawn thick in ink, then filled on top. */
const solid = (shapes, fill) =>
  `<g stroke-width="3.4">${shapes}</g><g fill="${fill}" stroke="none">${shapes}</g>`;

const STAR = "M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z";
const HEART = "M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z";
const DROP = "M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z";

const PATHS = {
  paw: solid(
    `<ellipse cx="5.8" cy="10.2" rx="2" ry="2.6"/><ellipse cx="9.8" cy="5.8" rx="2" ry="2.6"/>
     <ellipse cx="14.2" cy="5.8" rx="2" ry="2.6"/><ellipse cx="18.2" cy="10.2" rx="2" ry="2.6"/>
     <path d="M12 11c-3 0-6 4-6 6.6 0 2 1.6 3 3.2 2.6 1.2-.3 1.8-.8 2.8-.8s1.6.5 2.8.8c1.6.4 3.2-.6 3.2-2.6 0-2.6-3-6.6-6-6.6z"/>`,
    PINK,
  ),
  food: `<path d="M5 13c0-3.6 3.2-6 7-6s7 2.4 7 6z" fill="#d99a6c"/>
    <circle cx="9.5" cy="10.4" r=".9" fill="${INK}" stroke="none"/><circle cx="13.6" cy="9.4" r=".9" fill="${INK}" stroke="none"/>
    <path d="M3 13h18l-1.6 5.2a2 2 0 0 1-1.9 1.4H6.5a2 2 0 0 1-1.9-1.4z" fill="#8fc8f0"/>`,
  water: `<path d="${DROP}" fill="${BLUE}"/><path d="M9.3 14.3a2.8 2.8 0 0 0 2.3 2.6" stroke="#fff" stroke-width="1.5"/>`,
  treat: `<g transform="rotate(-35 12 12)">${solid(
    `<rect x="7" y="10" width="10" height="4" rx="1"/><circle cx="6.6" cy="9.7" r="2.5"/><circle cx="6.6" cy="14.3" r="2.5"/>
     <circle cx="17.4" cy="9.7" r="2.5"/><circle cx="17.4" cy="14.3" r="2.5"/>`,
    CREAM,
  )}</g>`,
  ball: `<circle cx="12" cy="12" r="8" fill="${YELLOW}"/>
    <path d="M5.2 9.2c4.2 2.2 9.4 2.2 13.6 0M5.2 14.8c4.2-2.2 9.4-2.2 13.6 0" stroke="#fff8d0" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="8"/>`,
  tree: `<rect x="10.5" y="13.5" width="3" height="7.5" rx="1" fill="${BROWN}"/>
    ${solid(`<circle cx="12" cy="8.5" r="5.5"/><circle cx="7.8" cy="12" r="4"/><circle cx="16.2" cy="12" r="4"/>`, GREEN)}`,
  bath: `<circle cx="8" cy="7.5" r="2.2" fill="#fff"/><circle cx="12.6" cy="5.6" r="2.8" fill="#fff"/><circle cx="16.8" cy="8.4" r="1.8" fill="#fff"/>
    <path d="M7 19.2 6 21M17 19.2l1 1.8"/>
    <path d="M2.5 11.5h19v2.5a5.5 5.5 0 0 1-5.5 5.5H8a5.5 5.5 0 0 1-5.5-5.5z" fill="#bfe0ff"/>`,
  cap: `<path d="M6.5 11v4c0 1.6 2.5 3 5.5 3s5.5-1.4 5.5-3v-4" fill="${LAVENDER}"/>
    <path d="M2 9l10-4.5L22 9l-10 4.5z" fill="${LAVENDER}"/>
    <path d="M19.5 10v4.5"/><circle cx="19.5" cy="15.8" r="1.2" fill="${PINK}"/>`,
  moon: `<path d="M15.5 3.5a8.5 8.5 0 1 0 5 13 7 7 0 0 1-5-13z" fill="#ffe08a"/>
    <path d="M19 4.5v2M18 5.5h2" stroke-width="1.3"/>`,
  bulb: `<path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v.5h5V16c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" fill="#ffe08a"/>
    <path d="M9.8 19h4.4M10.6 21.2h2.8"/><path d="M10.5 7.5a2.5 2.5 0 0 0-1.6 2" stroke="#fff" stroke-width="1.4"/>`,
  broom: `<path d="M19 3l-6 7.5" stroke-width="2.2"/>
    <path d="M10.6 9.2l4.6 3.4-3.2 6.9c-.4.9-1.5 1.2-2.3.7l-4.6-2.9c-.8-.5-1-1.6-.4-2.4z" fill="#ffd98a"/>
    <path d="M8.6 13.4 6.9 16.3M11 15l-1.7 3.1" stroke-width="1.3"/>`,
  heart: `<path d="${HEART}" fill="#ff8fab"/><path d="M7.4 10.2a2.4 2.4 0 0 1 1.9-2.1" stroke="#fff" stroke-width="1.4"/>`,
  heartEmpty: `<path d="${HEART}" fill="#fff"/>`,
  bolt: `<path d="M13.5 2.5 5.5 13.5h5.5l-1.5 8 8-11h-5.5z" fill="${YELLOW}"/>`,
  bubbles: `<circle cx="9" cy="14" r="5.2" fill="#d6efff"/><circle cx="16.6" cy="8.2" r="3.2" fill="#d6efff"/><circle cx="17.4" cy="16.8" r="2" fill="#d6efff"/>
    <path d="M6.6 12.6a2.6 2.6 0 0 1 1.6-1.8" stroke="#fff" stroke-width="1.4"/>`,
  sparkle: `<path d="M11 2.5c.8 4.6 2.9 6.7 7.5 7.5-4.6.8-6.7 2.9-7.5 7.5-.8-4.6-2.9-6.7-7.5-7.5 4.6-.8 6.7-2.9 7.5-7.5z" fill="${YELLOW}"/>
    <path d="M18.5 15.5c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7z" fill="#fff" stroke-width="1.2"/>`,
  star: `<path d="${STAR}" fill="${YELLOW}"/>`,
  confetti: `<rect x="3.5" y="4.5" width="3" height="5.5" rx="1" transform="rotate(-20 5 7.2)" fill="${PINK}"/>
    <rect x="15.5" y="3" width="3" height="5.5" rx="1" transform="rotate(25 17 5.7)" fill="${BLUE}"/>
    <circle cx="11.5" cy="11.5" r="2" fill="${YELLOW}"/>
    <rect x="5" y="14.5" width="3" height="5.5" rx="1" transform="rotate(30 6.5 17.2)" fill="${GREEN}"/>
    <path d="M14 16.5c1.5 0 1.5 2 3 2s1.5-2 3-2" stroke="${LAVENDER}" stroke-width="2"/>`,
  zzz: `<g stroke="#9f8fd6" stroke-width="2.2"><path d="M3.5 11h5l-5 6h5"/><path d="M12 5h4l-4 5h4"/><path d="M17.5 13h3.5l-3.5 4.5h3.5"/></g>`,
  book: `<path d="M12 6.5C10 5 7.5 4.5 4 4.8v13.5c3.5-.3 6 .2 8 1.7 2-1.5 4.5-2 8-1.7V4.8c-3.5-.3-6 .2-8 1.7z" fill="${LAVENDER}"/>
    <path d="M12 6.5V20"/><path d="M6.5 8.5c1.5-.1 2.8.2 3.8.7M6.5 11.5c1.5-.1 2.8.2 3.8.7" stroke-width="1.3"/>`,
  check: `<circle cx="12" cy="12" r="9" fill="${GREEN}"/><path d="M7.8 12.3l2.8 2.8 5.6-5.8" stroke-width="2.2"/>`,
  poop: solid(
    `<ellipse cx="12" cy="18" rx="8" ry="3.2"/><ellipse cx="12" cy="13.6" rx="6" ry="2.9"/><ellipse cx="12" cy="9.6" rx="4" ry="2.5"/>
     <path d="M10.5 8.5c0-2.6 1.4-4.2 3.6-5-.6 1.4-.4 2.6.6 3.6"/>`,
    "#b0805c",
  ),
  door: `<rect x="6" y="3" width="12" height="18" rx="1.5" fill="${BROWN}"/><circle cx="15" cy="12.5" r="1" fill="${INK}" stroke="none"/><path d="M3.5 21h17"/>`,
  search: `<circle cx="10.5" cy="10.5" r="6" fill="#e8f4ff"/><path d="M15 15l5.5 5.5" stroke-width="3"/>`,
  chat: `<path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-9.5l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 15V6.5A1.5 1.5 0 0 1 4 5z" fill="${LAVENDER}"/>
    <g fill="${INK}" stroke="none"><circle cx="8" cy="10.8" r="1.1"/><circle cx="12" cy="10.8" r="1.1"/><circle cx="16" cy="10.8" r="1.1"/></g>`,
  download: `<path d="M4 14.5v4A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-4" stroke-width="2"/><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" stroke-width="2"/>`,
  phone: `<rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="#fff"/><path d="M12 8v6M9 11h6" stroke-width="2"/><path d="M10.5 18.5h3"/>`,
  fullscreen: `<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke-width="2"/>`,
  exitFullscreen: `<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" stroke-width="2"/>`,
  share: `<path d="M8.5 9H6.5A1.5 1.5 0 0 0 5 10.5v9A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 17.5 9h-2" stroke-width="1.8"/>
    <path d="M12 3v11M8.5 6.5 12 3l3.5 3.5" stroke-width="1.8"/>`,
};

/** The names of all the icons. */
export const ICON_NAMES = Object.keys(PATHS);

const svg = (inner, cls) =>
  `<svg class="icon${cls ? ` ${cls}` : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

/** An icon as SVG markup, decorative (hidden from screen readers). */
export function icon(name, cls = "") {
  const inner = PATHS[name];
  if (!inner) throw new Error(`No icon named ${name}`);
  return svg(inner, cls);
}

/* ---------- the pet's face, for moods ---------- */

const EYES = {
  normal: `<g fill="${INK}" stroke="none"><circle cx="9.3" cy="11" r="1.3"/><circle cx="14.7" cy="11" r="1.3"/></g>`,
  closed: `<path d="M8 11.2q1.3 1 2.6 0M13.4 11.2q1.3 1 2.6 0"/>`,
  happy: `<path d="M8 11.8q1.3-1.8 2.6 0M13.4 11.8q1.3-1.8 2.6 0"/>`,
  wide: `<g fill="${INK}" stroke="none"><circle cx="9.3" cy="11" r="1.8"/><circle cx="14.7" cy="11" r="1.8"/></g>
    <g fill="#fff" stroke="none"><circle cx="9.9" cy="10.4" r=".6"/><circle cx="15.3" cy="10.4" r=".6"/></g>`,
  half: `<path d="M8 10.8h2.6M13.4 10.8h2.6"/><g fill="${INK}" stroke="none"><path d="M8.2 11a1.1 1.1 0 0 0 2.2 0z"/><path d="M13.6 11a1.1 1.1 0 0 0 2.2 0z"/></g>`,
  sad: `<g fill="${INK}" stroke="none"><circle cx="9.3" cy="11.4" r="1.2"/><circle cx="14.7" cy="11.4" r="1.2"/></g><path d="M7.8 8.8l2.4.9M16.2 8.8l-2.4.9" stroke-width="1.3"/>`,
};
const MOUTHS = {
  smile: `<path d="M10.5 14.8q1.5 1.3 3 0"/>`,
  big: `<path d="M9.5 14.2h5a2.5 2.5 0 0 1-5 0z" fill="#ff8fab"/>`,
  flat: `<path d="M10.6 15.2h2.8"/>`,
  frown: `<path d="M10.5 15.8q1.5-1.3 3 0"/>`,
  open: `<ellipse cx="12" cy="15.3" rx="1.4" ry="1.2" fill="${INK}" stroke="none"/>`,
  wavy: `<path d="M9.8 15.4q.7-.8 1.4 0t1.4 0 1.4 0"/>`,
  tongue: `<path d="M10.5 14.6q1.5 1.1 3 0"/><path d="M11.3 15.1v1.4a.7.7 0 0 0 1.4 0v-1.4" fill="#ff8fab" stroke-width="1.1"/>`,
};
const EXTRAS = {
  zzz: `<path d="M17.5 1.8h3l-3 3.2h3" stroke="#9f8fd6" stroke-width="1.5"/>`,
  tear: `<path d="M16 12.6c.6.9.9 1.4.9 1.8a.9.9 0 0 1-1.8 0c0-.4.3-.9.9-1.8z" fill="${BLUE}" stroke-width="1"/>`,
  sweat: `<path d="M19.6 2.5c.8 1.2 1.2 1.9 1.2 2.4a1.2 1.2 0 0 1-2.4 0c0-.5.4-1.2 1.2-2.4z" fill="${BLUE}" stroke-width="1"/>`,
  sparkle: `<path d="M19.5 1c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z" fill="${YELLOW}" stroke-width="1"/>`,
  stink: `<path d="M18.5 1.5q1 1 0 2t0 2M21 2.5q1 1 0 2t0 2" stroke="#7cc596" stroke-width="1.2"/>`,
};
/** Expression for each mood key in needs.js. */
const FACES = {
  asleep: ["closed", "smile", "zzz"],
  tummy: ["half", "wavy", null, "#bfe8c8"],
  hungry: ["wide", "open"],
  thirsty: ["half", "tongue"],
  potty: ["wide", "flat", "sweat"],
  sleepy: ["half", "open"],
  lonely: ["sad", "frown", "tear"],
  bored: ["half", "flat"],
  stinky: ["normal", "wavy", "stink"],
  ecstatic: ["happy", "big", "sparkle"],
  happy: ["happy", "smile"],
  content: ["normal", "smile"],
  sad: ["sad", "frown", "tear"],
};

/** The pet's own face in its fur color, with the expression for a mood (NP-UI-12). */
export function moodFace(key, cls = "") {
  const [eyes, mouth, extra, cheeks = PINK] = FACES[key] || FACES.content;
  return svg(
    `<rect x="4.5" y="5" width="15" height="14.5" rx="4.5" fill="var(--pet, #ffc8a8)"/>
     <path d="M7.5 5.2C4 4.6 1.6 7.6 2 11.8c.1 1.3 1.4 1.8 2.4 1L7 10.6z" fill="var(--pet-dark, #e0a98a)"/>
     <path d="M16.5 5.2c3.5-.6 5.9 2.4 5.5 6.6-.1 1.3-1.4 1.8-2.4 1L17 10.6z" fill="var(--pet-dark, #e0a98a)"/>
     <g fill="${cheeks}" stroke="none" opacity=".8"><circle cx="7.4" cy="14" r="1.3"/><circle cx="16.6" cy="14" r="1.3"/></g>
     <path d="M10.8 12.9h2.4l-1.2 1.1z" fill="${INK}" stroke-width="1"/>
     ${EYES[eyes]}${MOUTHS[mouth]}${extra ? EXTRAS[extra] : ""}`,
    `face ${cls}`.trim(),
  );
}

export const MOOD_KEYS = Object.keys(FACES);
