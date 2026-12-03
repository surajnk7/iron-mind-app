import { createStore, type StoreApi } from "zustand/vanilla";
import { useStore } from "zustand";

/** Chrome's install prompt event (not in the DOM typings). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaState {
  /** The browser's own idea of being online. Starts true so nothing flashes while prerendering. */
  online: boolean;
  /** A newer version is installed and waiting for the person to accept it. */
  updateReady: boolean;
  /**
   * The service worker is active, which only happens after every built file and the "/" and "/offline" pages
   * were saved: this device can now launch Iron Mind without a connection. False until then (and when no
   * worker can run), so nothing promises offline use before it is true.
   */
  offlineReady: boolean;
  installEvent: InstallPromptEvent | null;
  /** Already running as an installed app. */
  standalone: boolean;
  /** iPhone/iPad Safari: no install prompt exists, only "Add to Home Screen". */
  ios: boolean;
}

export const pwaStore: StoreApi<PwaState> = createStore<PwaState>()(() => ({ online: true, updateReady: false, offlineReady: false, installEvent: null, standalone: false, ios: false }));

export const usePwa = <T,>(selector: (s: PwaState) => T): T => useStore(pwaStore, selector);
