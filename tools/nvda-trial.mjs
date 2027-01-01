// Trial: the board's empty cells. Not for merge.
import { resolve } from 'node:path';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
const real = process.platform === 'win32';
const nvda = real ? (await import('@guidepup/guidepup')).nvda : null;
const server = await serve(resolve(process.argv[2]));
const browser = await launch({ headless: !real });
const MAPS = {
	'as is': () => {},
	'empty cell is a group': () => { for (const c of document.querySelectorAll('.fs-kb-cell')) c.setAttribute('role', c.querySelector('.fs-kb-card') ? 'list' : 'group'); },
	'empty cell is a group, board a toolbar': () => { for (const c of document.querySelectorAll('.fs-kb-cell')) c.setAttribute('role', c.querySelector('.fs-kb-card') ? 'list' : 'group'); document.querySelector('.fs-kb')?.setAttribute('role', 'toolbar'); },
};
for (const [name, map] of Object.entries(MAPS)) for (const rows of [12, 40]) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
	await page.addInitScript(() => { window.got = []; addEventListener('keydown', (e) => e.key !== 'Control' && window.got.push(e.key), true); });
	await nvda?.start();
	await page.goto(`http://127.0.0.1:${server.address().port}/kanban.html?rows=${rows}`);
	await page.locator('.fs-kb-card').first().waitFor();
	await page.evaluate(map);
	await page.bringToFront();
	await page.waitForTimeout(real ? 2500 : 100);
	await page.locator('.fs-kb-card').first().focus();
	await page.waitForTimeout(real ? 1500 : 100);
	console.log(`##### ${name}, ${rows}`);
	const walk = rows === 12 ? 'RRRLLLRLRRLLDDUU' : 'RLRLRLDUDU';
	for (const c of walk) {
		const k = { R: 'ArrowRight', L: 'ArrowLeft', U: 'ArrowUp', D: 'ArrowDown' }[c];
		await nvda?.clearSpokenPhraseLog();
		await (nvda ?? page.keyboard).press(k);
		await page.waitForTimeout(real ? 1000 : 50);
		const at = await page.evaluate(() => { const a = document.activeElement; return `${window.got.splice(0)} -> ${a.className} ${(a.getAttribute('aria-label') ?? a.textContent).slice(0, 40)}`; });
		console.log(`  ${k}: ${at}   said: ${nvda ? (await nvda.spokenPhraseLog()).join(' / ').slice(0, 200) : ''}`);
	}
	await nvda?.stop();
	await page.close();
}
await browser.close();
server.close();
