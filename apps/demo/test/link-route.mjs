// Checks a drawn Gantt link against the timeline's routeLink route for its two bars.
import { LINK_SEP_PX } from '../../../packages/timeline/src/index.ts';

/**
 * Whether `got` is `want`, a routeLink route, with its first or last vertical run moved as spreadRuns moves one: both
 * run points together, away from the bar end the run hangs on, by whole LINK_SEP_PX steps, at most three.
 */
export function onRoute(got, want, near) {
  const n = want.length;
  if (got.length !== n) return false;
  return want.every((w, k) => {
    if (near(got[k], w)) return true;
    if (k % 2) return false;
    const j = got[k] === got[k + 2] && want[k] === want[k + 2] ? k : got[k] === got[k - 2] && want[k] === want[k - 2] ? k - 2 : -1;
    if (j !== 2 && j !== n - 6) return false;
    const steps = ((got[k] - w) / LINK_SEP_PX) * Math.sign(w - (j === 2 ? want[0] : want[n - 2]));
    return Math.abs(steps - Math.round(steps)) < 0.01 && steps > 0.5 && steps < 3.5;
  });
}
