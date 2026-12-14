/** iOS-style navigation: the care sheet with its Care / Profile switch on portrait phones (NP-UI-15), and the
 * profile's sheets (NP-UI-14). */

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Swiping a sheet down this far (px) closes it; less snaps it back, unless it was a quick flick. */
export const SWIPE_CLOSE = 80;
const FLICK_SPEED = 0.5; // px per ms, over the last part of the swipe
const CLOSE_MS = 220;

/** Follows a drag's last few positions, to tell a quick flick from a slow drag. */
function trackSpeed(t, y) {
  const samples = [[t, y]];
  return {
    add(t, y) {
      samples.push([t, y]);
      if (samples.length > 6) samples.shift();
    },
    /** px per ms from the oldest kept sample to (t, y): positive when moving down the screen. */
    speed(t, y) {
      const [t0, y0] = samples[0];
      return (y - y0) / Math.max(1, t - t0);
    },
  };
}

/** The Care / Profile switch at the top of the care sheet. The CSS shows only the selected panel, and only
 * on portrait phones; elsewhere both panels show and the switch is hidden. */
export function setupTabs(app, onChange = () => {}) {
  const tabs = [...app.querySelectorAll('[role="tab"]')];
  const select = (tab, focus) => {
    const again = app.dataset.tab === tab.dataset.tab;
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
    }
    app.dataset.tab = tab.dataset.tab;
    if (focus) tab.focus();
    onChange(tab.dataset.tab, again);
  };
  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(tab);
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(tabs[(next + tabs.length) % tabs.length], true);
    });
  }
}

/** Close a sheet with its slide-down animation. The browser puts focus back where it was. */
export function closeSheet(sheet) {
  if (!sheet.open || sheet.classList.contains("closing")) return;
  sheet.classList.add("closing");
  setTimeout(() => {
    sheet.classList.remove("closing");
    sheet.style.transform = "";
    sheet.close();
  }, reduceMotion() ? 120 : CLOSE_MS);
}

/** Lets a finger (or mouse) drag the sheet down by its handle: past SWIPE_CLOSE px or flicked, it closes. */
function swipeToClose(sheet, handle) {
  let drag = null;
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button, a, input") || sheet.classList.contains("closing")) return;
    drag = { id: e.pointerId, y0: e.clientY, dy: 0, track: trackSpeed(e.timeStamp, 0) };
    handle.setPointerCapture?.(e.pointerId);
    sheet.classList.add("dragging");
  });
  handle.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = Math.max(0, e.clientY - drag.y0);
    drag.track.add(e.timeStamp, drag.dy);
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const speed = drag.track.speed(e.timeStamp, drag.dy);
    const close = e.type === "pointerup" && (drag.dy > SWIPE_CLOSE || (drag.dy > 20 && speed > FLICK_SPEED));
    drag = null;
    sheet.classList.remove("dragging");
    if (close) closeSheet(sheet);
    else sheet.style.transform = "";
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}

/** Every `dialog.sheet`: Done, Escape, a tap outside it and a swipe down close it, animated.
 * Buttons with `data-sheet="<id>"` open their sheet. */
export function setupSheets(root = document) {
  for (const sheet of root.querySelectorAll("dialog.sheet")) {
    sheet.querySelector(".sheet-done")?.addEventListener("click", () => closeSheet(sheet));
    sheet.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeSheet(sheet);
    });
    // A click on the backdrop lands on the dialog itself, outside its box.
    sheet.addEventListener("click", (e) => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet(sheet);
    });
    swipeToClose(sheet, sheet.querySelector(".sheet-head") || sheet);
  }
  for (const opener of root.querySelectorAll("[data-sheet]")) {
    opener.addEventListener("click", (e) => openSheet(document.getElementById(opener.dataset.sheet), e));
  }
}

/** Open a sheet. From the keyboard, focus starts on Done; after a tap or a click (`e.detail` > 0) it
 * starts on the sheet itself, so no focus ring shows on Done (NP-UI-14). Either way Tab reaches Done,
 * and closing the sheet puts focus back where it was. */
export function openSheet(sheet, e) {
  if (!sheet?.showModal) return;
  sheet.showModal();
  if (e?.detail > 0) {
    sheet.tabIndex = -1;
    sheet.focus();
  }
}

/* ---------- the care sheet on portrait phones (NP-UI-15) ---------- */

/** A drag starts after this much vertical movement (px), so a tap on a button stays a tap. */
export const DRAG_START = 8;
const DETENTS = ["peek", "half", "full"];
const LABELS = { peek: "Show more", half: "Show everything", full: "Show less" };
const PHONE = "(orientation: portrait) and (max-width: 599px)";

/** The Care / Profile panel as a sheet you pull up from the bottom edge, like Apple Maps: peek shows the
 * Care / Profile switch and the first row of buttons, half the whole section (all 9 buttons, or the profile's
 * rows), full everything.
 * Returns { setDetent, lower, onTab }. Does nothing outside portrait phones. */
export function setupCareSheet(app) {
  const sheet = app.querySelector("#care-sheet");
  const grabber = sheet.querySelector("#care-grabber");
  const phone = window.matchMedia?.(PHONE);
  const isPhone = () => !!phone?.matches;
  let detent = "peek";

  const panel = () => sheet.querySelector(`#tab-${app.dataset.tab}`);
  /** The sheet's height (px) at each detent, from where its content sits right now. */
  function heights() {
    const top = sheet.getBoundingClientRect().top;
    const p = panel();
    // The sheet reaches the bottom edge; its content stops its bottom padding (none on phones) above it.
    const inset = parseFloat(getComputedStyle(sheet).paddingBottom) || 0;
    const below = (el, pad) => el.getBoundingClientRect().bottom + p.scrollTop - top + pad + inset;
    const full = app.clientHeight - app.querySelector(".top").offsetHeight - 8;
    const first = app.querySelector(".actions button");
    const peek = below(first, 10);
    const half = app.dataset.tab === "care" ? below(app.querySelector(".actions button:last-child"), 14) : below(app.querySelector("#tab-profile .group"), 14);
    return { peek: Math.min(peek, full), half: Math.min(Math.max(half, peek), full), full };
  }
  function apply(h) {
    sheet.style.height = `${Math.round(h)}px`;
  }
  function setDetent(name) {
    if (!isPhone()) return;
    detent = name;
    sheet.dataset.detent = name;
    grabber.setAttribute("aria-expanded", name !== "peek");
    grabber.setAttribute("aria-label", LABELS[name]);
    if (name !== "full") for (const p of sheet.querySelectorAll(".tab-panel")) p.scrollTop = 0;
    const h = heights();
    apply(h[name]);
    app.style.setProperty("--peek", `${Math.round(h.peek)}px`);
  }
  function reset() {
    if (isPhone()) return setDetent(detent);
    sheet.style.height = "";
    app.style.removeProperty("--peek");
  }

  grabber.addEventListener("click", () => {
    if (suppress) return;
    setDetent(DETENTS[(DETENTS.indexOf(detent) + 1) % DETENTS.length]);
  });

  // Drag the sheet: anywhere on it at peek and half, only by the grabber at full (the content scrolls).
  let drag = null;
  let suppress = false;
  sheet.addEventListener("pointerdown", (e) => {
    if (!isPhone() || !e.isPrimary || e.button !== 0) return;
    if (detent === "full" && !e.target.closest(".grabber-btn")) return;
    drag = { id: e.pointerId, y0: e.clientY, h0: sheet.getBoundingClientRect().height, moving: false, track: null };
  });
  sheet.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moving) {
      if (Math.abs(dy) < DRAG_START) return;
      drag.moving = true;
      drag.track = trackSpeed(e.timeStamp, e.clientY);
      sheet.setPointerCapture?.(e.pointerId);
      sheet.classList.add("dragging");
    }
    drag.track.add(e.timeStamp, e.clientY);
    const h = heights();
    apply(Math.min(h.full, Math.max(h.peek * 0.85, drag.h0 - dy)));
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moving) return;
    sheet.classList.remove("dragging");
    // The drag ends here: the click that follows it isn't a tap on a button.
    suppress = true;
    setTimeout(() => (suppress = false), 0);
    const now = sheet.getBoundingClientRect().height;
    const h = heights();
    const speed = e.type === "pointerup" ? d.track.speed(e.timeStamp, e.clientY) : 0;
    let to;
    if (speed < -FLICK_SPEED) to = DETENTS.find((n) => h[n] > now + 1) || "full";
    else if (speed > FLICK_SPEED) to = [...DETENTS].reverse().find((n) => h[n] < now - 1) || "peek";
    else to = DETENTS.reduce((a, b) => (Math.abs(h[b] - now) < Math.abs(h[a] - now) ? b : a));
    setDetent(to);
  };
  sheet.addEventListener("pointerup", end);
  sheet.addEventListener("pointercancel", end);
  sheet.addEventListener(
    "click",
    (e) => {
      if (!suppress) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );

  // Tabbing to a button the sheet hides raises the sheet to show it.
  sheet.addEventListener("focusin", (e) => {
    if (!isPhone() || e.target === grabber) return;
    // The browser may have scrolled the clipped panel to show it: measure from the top.
    if (detent !== "full") panel().scrollTop = 0;
    const r = e.target.getBoundingClientRect();
    const s = sheet.getBoundingClientRect();
    if (r.bottom <= s.bottom) return;
    const h = heights();
    setDetent(detent === "peek" && r.bottom - s.top <= h.half ? "half" : "full");
    e.target.scrollIntoView?.({ block: "nearest" });
  });

  phone?.addEventListener?.("change", reset);
  new ResizeObserver(reset).observe(app);
  // Start at the right height, without sliding there from the stylesheet's guess.
  sheet.classList.add("dragging");
  reset();
  requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.remove("dragging")));

  return {
    setDetent,
    /** A tap in the room: lower the sheet so the room shows. */
    lower: () => detent !== "peek" && setDetent("peek"),
    /** Care or Profile was chosen in the switch (`again`: it was already selected). */
    onTab(tab, again) {
      if (again) setDetent(detent === "peek" ? "half" : "peek");
      else setDetent(detent === "peek" ? "half" : detent);
    },
  };
}
