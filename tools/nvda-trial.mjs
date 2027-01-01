// Trial: what browse mode reads. Not for merge.
import { resolve } from 'node:path';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
const { nvda } = await import('@guidepup/guidepup');
const server = await serve(resolve(process.argv[2]));
const browser = await launch({ headless: false });
for (const [path, item, lines] of [['kanban.html?card=controls', '.fs-kb-card', 8], ['kanban.html?rows=12', '.fs-kb-card', 12], ['scheduler.html', '.fs-sched-main .fs-sched-ev', 8], ['scheduler.html?view=month', '.fs-sched-cell', 10], ['scheduler.html?view=agenda', '.fs-sched-agenda-row[data-key]', 6], ['scheduler.html?view=resource-week', '.fs-sched-main .fs-sched-ev', 8], ['timeline-view.html', '.fs-tl-item', 8], ['gantt.html?tasks=12', '.fs-gantt-bar', 6]]) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
	await nvda.start();
	await page.goto(`http://127.0.0.1:${server.address().port}/${path}`);
	await page.locator(item).first().waitFor();
	await page.bringToFront();
	await page.waitForTimeout(2500);
	await page.locator(item).first().focus();
	await page.waitForTimeout(1500);
	const say = async (k) => { await nvda.clearSpokenPhraseLog(); await nvda.press(k); await page.waitForTimeout(700); console.log(`  ${k}: ${(await nvda.spokenPhraseLog()).join(' / ').slice(0, 300)}`); };
	console.log(`##### ${path}`);
	await say('Escape');
	for (let i = 0; i < 3; i++) await say('ArrowUp');
	for (let i = 0; i < lines; i++) await say('ArrowDown');
	await say('Enter');
	console.log(`  focus after the press: ${await page.evaluate(() => document.activeElement.className)}, selected ${await page.evaluate(() => document.querySelectorAll('[data-selected],[aria-selected=true],.fs-selected').length)}`);
	await nvda.stop();
	await page.close();
}
await browser.close();
server.close();
