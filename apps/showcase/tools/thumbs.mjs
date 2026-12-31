// Takes the small pictures of the blocks and the components, light and dark: node tools/thumbs.mjs <address of the running site> [name...]
// Each is drawn as narrow as on a phone, so its words can still be read when the picture is small.
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from '../../../tools/browser-gate.mjs';
import { BLOCK_GROUPS } from '../src/blocks.ts';

const [address, ...asked] = process.argv.slice(2);
if (!address) throw new Error('Give the address of the running site');

const first = (page) => page.locator('button:visible, [role=combobox]:visible').first();
const press = (find = first) => (box) => find(box).click();
const over = (what) => (box) => box.locator(what).first().hover();
const names = (list, step) => Object.fromEntries(list.split(' ').map((name) => [name, step]));
/** What shows itself only when it is opened, and how. */
const OPEN = {
  blocks: {
    ...names('plan-export assignment-picker column-chooser create-dialog share-dialog user-menu workspace-switcher help-menu notification-menu session-ending command-search task-detail recurrence-scope task-context-menu breadcrumb-menus', press()),
    'conflict-dialog': press((box) => box.getByRole('button', { name: 'Solve it' })), 'person-hover': over('a'), 'delete-confirm': press((box) => box.getByRole('button', { name: 'Delete' }).last()),
  },
  parts: {
    ...names('Dialog AlertDialog Sheet Popover Drawer FloatingPanel DropdownMenu Select Combobox CommandDialog Toaster ColorPicker MonthPicker MultiSelect TreeSelect', press()),
    ...names('DatePicker DateRangePicker TimePicker DateTimePicker SplitButton', press((box) => box.locator('button:visible').last())),
    Mention: async (box) => { await box.locator('textarea').click(); await box.page().keyboard.type('Ask @'); },
    Tour: press((box) => box.getByRole('button', { name: 'Show me around' })),
    NavigationMenu: press((box) => box.getByText('Products')), SkipLink: (box) => box.locator('a').focus(), Menubar: press((box) => box.getByRole('menuitem').first()),
    Tooltip: over('button'), HoverCard: over('a'), ContextMenu: (box) => box.locator('.fs-card').click({ button: 'right' }),
  },
};
/** A plan needs room for its names and its bars. */
const NARROW = ['assignment-picker', 'dependency-editor'];
const wide = (from, block, name) => (from === 'blocks' && block.data === 'plan' && !NARROW.includes(name) ? 620 : from === 'blocks' ? 400 : 340);

const browser = await launch();
const list = await browser.newPage();
await list.goto(`${address}/components`);
const parts = await list.locator('.shots a').evaluateAll((all) => all.map((one) => ({ name: one.textContent, at: one.getAttribute('href') })));
const all = [
  ...BLOCK_GROUPS.flatMap(({ id, blocks }) => Object.entries(blocks).map(([name, block]) => ({ name, from: 'blocks', at: `/blocks/${id}`, box: `#${name} .block-live`, room: wide('blocks', block, name) }))),
  ...parts.map(({ name, at }) => ({ name, from: 'parts', at, box: `.example[data-of="${name}"]`, room: wide('parts') })),
].filter(({ name }) => !asked.length || asked.includes(name));
for (const from of ['blocks', 'parts']) mkdirSync(new URL(`../public/thumbs/${from}/`, import.meta.url), { recursive: true });

/** Chrome writes the WebP itself, so no other program is needed. */
const small = (png) => list.evaluate(async (data) => {
  const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const canvas = Object.assign(document.createElement('canvas'), { width: 416, height: 260 });
  const draw = canvas.getContext('2d');
  draw.imageSmoothingQuality = 'high';
  draw.drawImage(picture, 0, 0, 416, 260);
  return canvas.toDataURL('image/webp', 0.75).split(',')[1];
}, png.toString('base64'));

/** The box around what is drawn: the thing itself, or what it opened, with its button when that is near. */
const around = (page, box) => page.evaluate((where) => {
  const root = document.querySelector(where);
  const seen = (one) => { const r = one.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(one).visibility !== 'hidden'; };
  const opened = [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=tooltip], .fs-toast, [data-slot=hover-card], [data-slot=popover]')].filter(seen);
  const modal = opened.some((one) => one.getAttribute('aria-modal') === 'true' || one.matches('dialog:modal, .fs-toast, [data-floating]'));
  const drawn = [...root.querySelectorAll('*')].filter((one) => {
    const style = getComputedStyle(one);
    return seen(one) && one.getBoundingClientRect().right <= innerWidth + 1 && (one.matches('svg, img, input, button, textarea, select') || [...one.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || parseFloat(style.borderTopWidth) > 0 || style.backgroundColor !== 'rgba(0, 0, 0, 0)');
  });
  const all = (modal ? opened : drawn.length + opened.length ? [...opened, ...drawn] : [root.firstElementChild]).map((one) => one.getBoundingClientRect());
  return { left: Math.min(...all.map((r) => r.left)), top: Math.min(...all.map((r) => r.top)), right: Math.max(...all.map((r) => r.right)), bottom: Math.max(...all.map((r) => r.bottom)) };
}, box);

let failed = false;
const take = async ({ name, from, at, box, room }) => {
  const page = await browser.newPage({ viewport: { width: room, height: 760 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  try {
    await page.goto(address + at);
    const live = page.locator(box);
    await live.scrollIntoViewIfNeeded();
    await page.waitForFunction((where) => { const inner = document.querySelector(where).firstElementChild; return inner && !inner.matches('.wait') && (inner.childElementCount > 0 || inner.textContent); }, box);
    // Alone on the screen, on one ground, so a small thing has nothing of the page beside it.
    await page.addStyleTag({ content: `.head, .ask { display: none !important; } ${box} { position: fixed !important; inset: 0 !important; z-index: 30; display: block !important; margin: 0 !important; width: auto !important; max-width: none !important; min-height: 0 !important; max-height: none !important; padding: 120px 16px !important; border: 0 !important; background: var(--fs-bg) !important; overflow: hidden !important; }` });
    await page.waitForTimeout(400);
    const open = OPEN[from][name];
    if (open) { await open(live); await page.waitForTimeout(500); }
    for (const mode of ['', '-dark']) {
      if (mode) await page.evaluate(() => document.querySelector('.head-icon[aria-label="Use dark colors"]').click());
      await page.waitForTimeout(600);
      const rect = await around(page, box);
      const width = Math.min(room, Math.max(rect.right - rect.left + 32, from === 'parts' ? 230 : 340)), height = width * 0.625;
      const tall = rect.bottom - rect.top + 32 > height;
      const x = Math.min(room - width, Math.max(0, (rect.left + rect.right - width) / 2));
      const y = Math.min(760 - height, Math.max(0, tall ? (name === 'Card' ? rect.bottom + 14 - height : rect.top - 14) : (rect.top + rect.bottom - height) / 2));
      const png = await page.screenshot({ clip: { x, y, width, height } });
      writeFileSync(new URL(`../public/thumbs/${from}/${name}${mode}.webp`, import.meta.url), Buffer.from(await small(png), 'base64'));
    }
  } catch (error) {
    failed = true;
    console.error(name, error.message.slice(0, 300));
  }
  await page.close();
};
await Promise.all(Array.from({ length: 6 }, async () => { while (all.length) await take(all.shift()); }));
await browser.close();
if (failed) process.exitCode = 1;
