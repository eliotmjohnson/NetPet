/** Installable, full-screen app: service worker, Install button, and a full-screen toggle. */

/** Running as an installed app. Page full screen (the Fullscreen API) also matches
 * display-mode: fullscreen in some browsers, so that case doesn't count. */
const installed = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  (window.matchMedia?.("(display-mode: fullscreen)").matches && !document.fullscreenElement) ||
  navigator.standalone === true;

export function setupPwa(button) {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* offline support is a bonus; the app works without it */
    });
  }
  document.documentElement.classList.toggle("installed", installed());

  let installEvent = null;
  const fullscreenOk = document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

  function show() {
    if (installEvent) {
      button.hidden = false;
      button.textContent = "⬇️ Install";
      button.setAttribute("aria-label", "Install Net Pet as an app");
      return;
    }
    if (fullscreenOk && !installed()) {
      const on = !!document.fullscreenElement;
      button.hidden = false;
      button.textContent = on ? "↙️ Exit" : "⛶ Full screen";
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

  button.addEventListener("click", async () => {
    if (installEvent) {
      const e = installEvent;
      installEvent = null;
      e.prompt();
      await e.userChoice.catch(() => null);
      show();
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
