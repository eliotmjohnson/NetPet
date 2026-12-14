/** Installable, full-screen app: service worker, Install button, and a full-screen toggle. */
import { icon } from "./icons.js";
import { openSheet } from "./nav.js";

/** Running as an installed app. Page full screen (the Fullscreen API) also matches
 * display-mode: fullscreen in some browsers, so that case doesn't count. */
const installed = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  (window.matchMedia?.("(display-mode: fullscreen)").matches && !document.fullscreenElement) ||
  navigator.standalone === true;

/** iPhone, iPad (including iPadOS, which reports itself as a Mac) and iPod. Every browser there
 * uses Safari's engine: none offers an install prompt, but all can "Add to Home Screen". */
const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function setupPwa(button) {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* offline support is a bonus; the app works without it */
    });
  }
  document.documentElement.classList.toggle("installed", installed());
  // Ask the browser not to clear the pet's save when space runs low. Installed apps usually get this.
  navigator.storage?.persist?.().catch(() => {});
  const iosHelp = document.getElementById("ios-install");

  let installEvent = null;
  const fullscreenOk = document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

  function show() {
    if (installEvent) {
      button.hidden = false;
      button.innerHTML = `${icon("download")} Install`;
      button.setAttribute("aria-label", "Install Net Pet as an app");
      return;
    }
    if (isIOS() && !installed() && iosHelp?.showModal) {
      button.hidden = false;
      button.innerHTML = `${icon("phone")} Install`;
      button.setAttribute("aria-label", "How to add Net Pet to your Home Screen");
      return;
    }
    if (fullscreenOk && !installed()) {
      const on = !!document.fullscreenElement;
      button.hidden = false;
      button.innerHTML = on ? `${icon("exitFullscreen")} Exit` : `${icon("fullscreen")} Full screen`;
      button.setAttribute("aria-label", on ? "Exit full screen" : "Play full screen");
      return;
    }
    button.hidden = true;
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    show();
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    show();
  });
  document.addEventListener("fullscreenchange", show);

  button.addEventListener("click", async (click) => {
    if (installEvent) {
      const e = installEvent;
      installEvent = null;
      e.prompt();
      await e.userChoice.catch(() => null);
      show();
      return;
    }
    if (isIOS() && !installed() && iosHelp?.showModal) {
      openSheet(iosHelp, click);
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    } catch {
      /* the browser said no (for example, not from a tap); nothing to do */
    }
  });
  show();
}
