/**
 * The scenario every framework page runs: N text rows (N from ?rows=, default 10,000), counters for
 * row component mounts and unmounts, and hooks the browser test drives.
 */
export const rows = Number(new URLSearchParams(location.search).get('rows') ?? 10_000);
export const item = (i: number): string => `row ${i}`;
export const ROW_HEIGHT = 32;

export const log = { mounted: 0, unmounted: 0 };

export interface DemoApi {
  setCount(n: number): void;
  unmount(): void;
}

declare global {
  interface Window {
    log: typeof log;
    demo: DemoApi;
  }
}

export function start(api: DemoApi): void {
  window.log = log;
  window.demo = api;
}

/** Marks the measured span. Call `begin` before mounting and `done` after the first rows exist. */
export const begin = (): void => void performance.mark('fs:render-start');
export const done = (): void => void performance.mark('fs:first-render');
