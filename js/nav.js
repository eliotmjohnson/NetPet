/** iOS-style navigation: the tab bar on portrait phones (NP-UI-13) and the profile's sheets (NP-UI-14). */

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Swiping a sheet down this far (px) closes it; less snaps it back, unless it was a quick flick. */
export const SWIPE_CLOSE = 80;
const FLICK_SPEED = 0.5; // px per ms, over the last part of the swipe
const CLOSE_MS = 220;

/** Care / Profile tabs. The CSS shows only the selected panel, and only on portrait phones;
 * elsewhere both panels show and the tab bar is hidden. */
export function setupTabs(app) {
  const tabs = [...app.querySelectorAll('[role="tab"]')];
  const select = (tab, focus) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
    }
    app.dataset.tab = tab.dataset.tab;
    if (focus) tab.focus();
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
    drag = { id: e.pointerId, y0: e.clientY, dy: 0, samples: [[e.timeStamp, 0]] };
    handle.setPointerCapture?.(e.pointerId);
    sheet.classList.add("dragging");
  });
  handle.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = Math.max(0, e.clientY - drag.y0);
    drag.samples.push([e.timeStamp, drag.dy]);
    if (drag.samples.length > 6) drag.samples.shift();
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [[t0, y0]] = drag.samples;
    const speed = (drag.dy - y0) / Math.max(1, e.timeStamp - t0);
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
    opener.addEventListener("click", () => document.getElementById(opener.dataset.sheet)?.showModal());
  }
}
