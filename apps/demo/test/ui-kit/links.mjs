// Scenarios of ui-links-<framework>.html: an address from data never runs as code, whatever component draws it.
import assert from 'node:assert/strict';

/** The addresses as the browser reads them: how many run code, how many were made harmless, and how many are left alone. */
const links = (page, where) =>
  page.locator(where).locator('a[href]').evaluateAll((all) => {
    const count = { code: 0, unsafe: 0, good: 0 };
    for (const link of all) count[link.protocol === 'javascript:' ? 'code' : link.protocol === 'unsafe:' ? 'unsafe' : link.hash === '#good' ? 'good' : 'code']++;
    return count;
  });
const list = { code: 0, unsafe: 4, good: 1 };
const one = { code: 0, unsafe: 1, good: 0 };

export const SCENARIOS = {
  async 'a script address does not stay in the page'(page) {
    for (const [where, want] of Object.entries({ tabs: list, tree: list, command: list, sidebar: list, site: one, attachment: one, trace: one })) assert.deepEqual(await links(page, `#${where}`), want, where);
    await page.getByRole('button', { name: 'Toast', exact: true }).click();
    await page.getByRole('link', { name: 'Open' }).waitFor();
    assert.deepEqual(await links(page, '.fs-toast'), one, 'toast');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('link', { name: 'Hidden 2' }).nth(2).waitFor();
    const site = await page.evaluate(() => [...document.querySelectorAll('a[href]')].filter((link) => link.protocol === 'javascript:').length);
    assert.equal(site, 0, 'the open panel');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('menu').waitFor();
    assert.deepEqual(await links(page, '[role=menu]'), list, 'menu');
  },
};
