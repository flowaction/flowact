// Bullet, waterfall, sunburst, box, range area, error bar, trend line and histogram plots (chart-parts.html): the keyboard reads each point and the ring stands on it, the
// table holds what is drawn, a right-to-left page mirrors it, and axe finds nothing.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe } from './ui-basics-page.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const SAID = {
  bullet: [['ArrowRight', 'Orders, Now: 86, target 80'], ['ArrowRight', 'On time, Now: 71, target 95']],
  waterfall: [['ArrowRight', 'Last month, Balance: 820, sum 820'], ['ArrowRight', 'Rent, Balance: -300, sum 520'], ['End', 'This month, Balance: total 610']],
  sunburst: [['ArrowRight', 'Build, Hours: 80'], ['ArrowDown', 'Build / API, Hours: 48'], ['ArrowRight', 'Build / UI, Hours: 32'], ['ArrowUp', 'Build, Hours: 80'], ['ArrowRight', 'Test, Hours: 20']],
  boxPlot: [['ArrowRight', 'North, Days: median 3.5, box 2.25 to 4.75, whiskers 1 to 5, outlier 20'], ['ArrowRight', 'South, Days: median 4, box 3 to 5, whiskers 2 to 6']],
  rangeArea: [['ArrowRight', 'May 1, Night to day: 7 to 16'], ['ArrowRight', 'May 2, Night to day: -2 to 11'], ['ArrowDown', 'May 2, Mean: 9']],
  errorBars: [['ArrowRight', 'Home, Now: 1.2, from 0.9 to 1.5'], ['ArrowDown', 'Home, Before: 1, low 0.8'], ['ArrowRight', 'Search, Before: 2, from 1.5 to 3'], ['End', 'Help, Before: 1.1']],
  trendLine: [['ArrowRight', 'January, Orders: 10'], ['ArrowDown', 'January, Trend: 9.628'], ['ArrowDown', 'March, Three-month average: 13'], ['ArrowRight', 'May, Three-month average: 17'], ['ArrowUp', 'May, Trend: 23.581']],
  histogram: [['ArrowRight', '0 to under 10, Orders: 1'], ['ArrowRight', '10 to under 20, Orders: 2'], ['End', '70 to under 80, Orders: 1']],
};
const TABLE = {
  bullet: [['Orders', '86', '80', '40', '70', '100'], ['On time', '71', '95', '60', '85', '100']],
  waterfall: [['Last month', '820', '820'], ['Rent', '-300', '520'], ['Refund', '90', '610'], ['This month', 'No value', '610']],
  sunburst: [['Build', '80'], ['Build / API', '48'], ['Build / UI', '32'], ['Test', '20'], ['Test / Unit', '20']],
  boxPlot: [['North', '1', '2.25', '3.5', '4.75', '5', '1'], ['South', '2', '3', '4', '5', '6', '0'], ['North', '20']],
  rangeArea: [['May 1', '7', '16', '12'], ['May 2', '-2', '11', '9'], ['May 3', '6', '15', '10']],
  errorBars: [['Home', '1.2', '0.9', '1.5', '1', '0.8', 'No value'], ['Search', '2.5', '2', '3', '2', '1.5', '3'], ['Help', '0.9', 'No value', 'No value', '1.1', 'No value', 'No value']],
  trendLine: [['January', '10', '9.628', 'No value'], ['February', '16', '13.116', 'No value'], ['March', '13', '16.605', '13'], ['April', 'No value', 'No value', 'No value'], ['May', '21', '23.581', '17'], ['June', '30', '27.07', '25.5']],
  histogram: [['0 to under 10', '1'], ['10 to under 20', '2'], ['20 to under 30', '4'], ['30 to under 40', '4'], ['40 to under 50', '2'], ['50 to under 60', '1'], ['60 to under 70', '0'], ['70 to under 80', '1']],
};

test('the keys, the table and the ring agree with what is drawn, both ways round', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const page = await browser.newPage({ viewport: { width: 900, height: 3000 } });
    const wrong = [];
    page.on('pageerror', (error) => wrong.push(error.message));
    await page.goto(`${base}/chart-parts.html${query}`);
    await page.waitForFunction(() => window.plots);
    for (const [kind, steps] of Object.entries(SAID)) {
      const plot = page.locator(`#${kind}`);
      await plot.locator('svg').first().focus();
      for (const [key, want] of steps) {
        // The arrows follow the drawing, so right to left goes on with the other one.
        await page.keyboard.press(query && key === 'ArrowRight' ? 'ArrowLeft' : key);
        assert.equal((await plot.locator('.fs-chart-live').textContent()).replaceAll('\u200B', ''), want, `${kind}${query}`);
        const ring = await plot.locator('.fs-chart-cursor').boundingBox();
        assert.ok(ring.width > 2 && ring.height > 2, `${kind}: a ring around ${want}`);
      }
      await plot.locator('summary').click();
      await plot.locator('tbody tr').first().waitFor();
      assert.deepEqual(await plot.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent))), TABLE[kind]);
      await plot.locator('summary').click();
    }
    const first = await page.locator('#waterfall svg rect').first().boundingBox();
    assert.equal(first.x > 450, query !== '', 'the first bar is at the start side');
    await axe(page, `chart-parts${query}`);
    assert.deepEqual(wrong, []);
    await page.close();
  }
});
