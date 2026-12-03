/**
 * Put keyboard focus back where it was after a dialog goes away without the browser doing it.
 * If the element that opened the dialog has since been replaced (a row that re-rendered after
 * being ticked, say), land on the page's <main> instead of dropping focus to the top of the page.
 *
 * Runs on the next frame: by then the dialog is out of the page and, if nothing took focus, the
 * browser has left it on <body>. If something else already has focus we leave it alone.
 */
export function restoreFocus(back: Element | null): void {
  if (typeof document === "undefined" || typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    if (back instanceof HTMLElement && back.isConnected) {
      back.focus();
      return;
    }
    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;
    if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
    main.focus({ preventScroll: true });
  });
}
