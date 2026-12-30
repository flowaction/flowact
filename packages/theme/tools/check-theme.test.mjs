import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORICAL, definePreset } from '@flowact/theme';
import { PRESETS, defaultPreset } from '@flowact/theme/presets';
import { checkThemes } from './check-theme.mjs';

test('the gate passes every built-in preset and names a failing pair with its variant', () => {
  const counts = { variants: 0, pairs: 0 };
  assert.deepEqual(checkThemes(PRESETS, counts), []);
  assert.equal(counts.variants, 30 * 4 * 2 * 3);
  const bad = definePreset({ ...defaultPreset, name: 'bad', modes: { light: { '--fs-selection': '#202020' } } });
  const lines = checkThemes([bad]);
  assert.ok(lines.length > 0);
  assert.match(lines[0], /^bad light standard default on-selection\/selection \d/);
});

test('the gate catches a categorical palette whose neighbors look the same in a vision variant', () => {
  // Red-green draws the safe palette in its own order, slots 3 and 5 first. Make them a red and a green that stay
  // apart in normal vision but merge under deuteranopia, as a palette edit could.
  const safe = CATEGORICAL.safe;
  const kept = [...safe];
  try {
    safe[2] = '#cc3311';
    safe[4] = '#668800';
    const lines = checkThemes([defaultPreset]);
    assert.ok(lines.length > 0);
    for (const line of lines) assert.match(line, /^default \w+ \w+ red-green chart-\d~chart-\d (protan|deutan) 0\.\d+ < 0\.1$/);
    assert.ok(lines.some((line) => line.startsWith('default light standard red-green chart-1~chart-2 deutan')));
  } finally {
    kept.forEach((color, i) => { safe[i] = color; });
  }
  assert.deepEqual(checkThemes([defaultPreset]), []);
});
