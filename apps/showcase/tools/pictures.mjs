// Takes the picture of every example screen in its own look, for the gallery of the site: node tools/pictures.mjs <address of the running site> [screen...]
import { launch } from '../../../tools/browser-gate.mjs';
import { SCREENS } from '../src/screens.ts';

const [address, ...asked] = process.argv.slice(2);
if (!address) throw new Error('Give the address of the running site');
const browser = await launch();
let failed = false;
for (const name of asked.length ? asked : Object.keys(SCREENS)) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => (failed = true, console.error(name, error.message)));
  page.on('console', (message) => message.type() === 'error' && (failed = true, console.error(name, message.text())));
  await page.goto(`${address}/live/${name}?preset=${SCREENS[name].look}`);
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && document.documentElement.dataset.fsPreset, null, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: new URL(`../public/screens/${name}.jpg`, import.meta.url).pathname, type: 'jpeg', quality: 82 });
  await page.close();
}
await browser.close();
if (failed) process.exitCode = 1;
