import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeHref } from '../src/safe-href.ts';

test('safe href: every spelling the browser reads as javascript: is made harmless, and any other address is left alone', () => {
  for (const href of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', '  javascript:x', '\u0001\u001Fjavascript:x', 'java\nscript:x', 'j\ta\rvascript\n:x', 'javascript://%0Aalert(1)']) {
    assert.equal(new URL(href, 'https://a.test/').protocol, 'javascript:', `${JSON.stringify(href)} is one`);
    assert.equal(safeHref(href), `unsafe:${href}`);
  }
  for (const href of ['#a', '/javascript:x', './javascript:x', 'https://a.test/?q=javascript:x', 'mailto:a@a.test', 'tel:1', 'app://open', 'data:text/plain,a', '', 'javascript', '\u00A0javascript:x']) assert.equal(safeHref(href), href);
  assert.equal(safeHref(undefined), undefined);
});
