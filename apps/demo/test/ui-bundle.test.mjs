// The basic UI kit's bundle size, one record per framework, and the proof that it stays out of everything else: a
// bundle of the Gantt, the grid or either wrapper package holds no @ui-sdk module and no kit module, so an app that
// draws a schedule never ships the behaviour library. A recorded size changes with a note in the pull request.
// No browser: runs in the Chrome pass only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserName } from '../../../tools/browser-gate.mjs';
import { bundle, chunks } from './bundle-gzip.mjs';

const skip = browserName() === 'chromium' ? false : 'node only: runs in the Chrome pass';

/** The app has its framework already, so a kit measurement leaves it out. */
const FRAMEWORKS = ['react', 'react-dom', 'react-dom/client', 'vue', 'svelte', 'svelte/*', '@angular/*', 'rxjs', 'rxjs/*'];

/**
 * [package, what an app imports, recorded gzip bytes of the components and their glue, without the framework].
 * Most of the three together is the behaviour library. One Button is small, and grows when a component stops being cut away. @flowact/ui-svelte has no single file record: the five components below hold it.
 */
const KITS = [
  ['ui-react', 'Button', 7_287],
  ['ui-vue', 'Button', 6_883],
  ['ui-react', 'Button, Dialog, Select', 95_965],
  ['ui-vue', 'Button, Dialog, Select', 98_078],
  ['ui-angular', 'Button, Dialog, Select', 109_353],
];

/** Five components a form needs: the gzip bytes an app loads at once, and those of the sheet, which waits for a call. */
const FIVE = 'Button, Select, Dialog, Tabs, DatePicker';
const FIVE_KITS = [
  ['ui-react', 114_221],
  ['ui-vue', 116_366],
  ['ui-svelte', 116_396],
  ['ui-angular', 130_824],
];

/** What an app that only draws a schedule imports. None of it may reach the kit or the behaviour library. */
const SCHEDULE = [
  ['createGantt', 'gantt'],
  ['createGrid', 'grid'],
  ['createScheduler', 'scheduler'],
  ['Gantt', 'react'],
  ['Gantt', 'vue'],
];

const foreign = (modules) => modules.filter((m) => /node_modules\/@ui-sdk\/|packages\/ui(-react|-vue|-svelte|-angular)?\/src\//.test(m)).sort();

test('each framework kit stays within 2 KiB of its recorded gzip', { skip }, async (t) => {
  for (const [pkg, names, recorded] of KITS) {
    const { gzip, modules } = await bundle(`export { ${names} } from '@flowact/${pkg}';`, undefined, { external: FRAMEWORKS });
    t.diagnostic(`${pkg} ${names}: ${gzip} B gzip, recorded ${recorded} B`);
    assert.deepEqual(modules.filter((m) => /packages\/time-editor\/src\//.test(m)), [], `${pkg} ${names} carries the date editor`);
    assert.ok(Math.abs(gzip - recorded) <= 2048, `${pkg} ${names} ${gzip} B, ${gzip - recorded} B from ${recorded} B`);
  }
});

test('the five components of a form load at most 1 KiB over their record, and neither the sheet, the clock nor the alias table', { skip }, async (t) => {
  for (const [pkg, recorded] of FIVE_KITS) {
    const { first, later, modules } = await chunks(`export { ${FIVE} } from '@flowact/${pkg}';`, undefined, { external: FRAMEWORKS });
    t.diagnostic(`${pkg}: ${first} B gzip at once, recorded ${recorded} B, ${later} B later`);
    assert.ok(Math.abs(first - recorded) <= 1024, `${pkg} ${first} B, ${first - recorded} B from ${recorded} B`);
    assert.deepEqual(modules.filter((m) => /sheet-presentation|time-editor\/src\/time-picker|time\/src\/tz-aliases/.test(m)), [], pkg);
  }
});

test('a schedule or grid bundle holds no kit module and no @ui-sdk module', { skip }, async (t) => {
  for (const [entry, pkg] of SCHEDULE) {
    const { gzip, modules } = await bundle(`export { ${entry} } from '@flowact/${pkg}';`);
    t.diagnostic(`${pkg} ${entry}: ${gzip} B gzip, ${modules.length} modules`);
    assert.deepEqual(foreign(modules), [], `${pkg} ${entry} pulled the kit in`);
  }
});
