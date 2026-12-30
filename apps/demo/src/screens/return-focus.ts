/** Closing the panel beside the views puts focus back on what it was opened from, as a dialog does by itself. */
let last: HTMLElement | undefined;
document.addEventListener('focusin', ({ target }) => {
  if (target instanceof HTMLElement && target.closest('.work-views')) last = target;
});

export const returnFocus = () => last?.isConnected && last.focus({ preventScroll: true });
