import { pwaStore, type InstallPromptEvent } from "./pwa-store";

let waiting: ServiceWorker | null = null;

/** The person accepted the update: let the waiting worker take over, then reload into the new version. */
export function applyUpdate(): void {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
  waiting.postMessage({ type: "SKIP_WAITING" });
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Wires the browser's online, install and service worker events into `pwaStore`. Returns the cleanup. */
export function startPwa(options: { registerWorker: boolean }): () => void {
  const sync = () => pwaStore.setState({ online: navigator.onLine });
  const onBeforeInstall = (e: Event) => {
    e.preventDefault(); // keep it for our own button
    pwaStore.setState({ installEvent: e as InstallPromptEvent });
  };
  const onInstalled = () => pwaStore.setState({ installEvent: null, standalone: true });

  pwaStore.setState({ online: navigator.onLine, standalone: isStandalone(), ios: isIos() });
  window.addEventListener("online", sync);
  window.addEventListener("offline", sync);
  window.addEventListener("beforeinstallprompt", onBeforeInstall);
  window.addEventListener("appinstalled", onInstalled);

  let reg: ServiceWorkerRegistration | null = null;
  const onVisible = () => {
    if (document.visibilityState === "visible") reg?.update().catch(() => {});
  };
  if (options.registerWorker && "serviceWorker" in navigator) {
    const flag = () => {
      // A waiting worker while a page is already controlled means an update, not the first install.
      if (reg?.waiting && navigator.serviceWorker.controller) {
        waiting = reg.waiting;
        pwaStore.setState({ updateReady: true });
      }
    };
    // `ready` resolves only once a worker is active, i.e. after its install saved everything needed to launch offline.
    navigator.serviceWorker.ready.then(
      () => pwaStore.setState({ offlineReady: true }),
      () => {},
    );
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((r) => {
        reg = r;
        flag();
        r.addEventListener("updatefound", () => {
          const installing = r.installing;
          installing?.addEventListener("statechange", () => installing.state === "installed" && flag());
        });
      })
      .catch(() => {
        /* no service worker (private mode, blocked): the app still works online */
      });
    document.addEventListener("visibilitychange", onVisible);
  }

  return () => {
    window.removeEventListener("online", sync);
    window.removeEventListener("offline", sync);
    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    window.removeEventListener("appinstalled", onInstalled);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
