import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bidiLevels, mirror, visualOrder } from '../src/bidi.ts';
import { textDirection } from '../src/index.ts';

/** Levels and the text in visual order, left to right. */
function laid(text: string, direction: 'ltr' | 'rtl' | 'auto'): { level: number; levels: string; visual: string } {
  const chars = Array.from(text);
  const { level, levels } = bidiLevels(chars.map((c) => c.codePointAt(0)!), direction);
  return { level, levels: levels.join(''), visual: visualOrder(levels).map((i) => chars[i]).join('') };
}

test('Hebrew words reverse and European digits keep their order inside them', () => {
  assert.deepEqual(laid('שלום 123 עולם', 'rtl'), { level: 1, levels: '1111122211111', visual: 'םלוע 123 םולש' });
  assert.deepEqual(laid('מחיר 50% הנחה', 'rtl'), { level: 1, levels: '1111122211111', visual: 'החנה 50% ריחמ' }, 'a percent sign joins its number (W5)');
  assert.deepEqual(laid('גרסה 2.5.1', 'rtl'), { level: 1, levels: '1111122222', visual: '2.5.1 הסרג' }, 'separators between digits join them (W4)');
});

test('a Hebrew run with Arabic-Indic digits reorders inside a left-to-right line', () => {
  assert.deepEqual(laid('abc אבג ١٢٣ def', 'ltr'), { level: 0, levels: '000011112220000', visual: 'abc ١٢٣ גבא def' });
  assert.deepEqual(laid('קוד 12-34', 'ltr'), { level: 0, levels: '111122222', visual: '12-34 דוק' }, 'a hyphen-minus between digits joins them (W4)');
});

test('European digits after Arabic letters are Arabic numbers (W2)', () => {
  assert.deepEqual(laid('سعر 25 دينار', 'rtl'), { level: 1, levels: '111122111111', visual: 'رانيد 25 رعس' });
  assert.deepEqual(laid('سعر 25 abc', 'ltr'), { level: 0, levels: '1111220000', visual: '25 رعس abc' });
});

test('the paragraph direction comes from the first strong character with auto', () => {
  assert.equal(laid('123 שלום abc', 'auto').level, 1);
  assert.equal(laid('123 abc שלום', 'auto').level, 0);
  assert.equal(laid('123', 'auto').level, 0, 'no strong character: left to right');
  assert.equal(laid('\u2067שלום\u2069 abc', 'auto').level, 0, 'an isolate is skipped');
});

test('textDirection is the direction dir=auto gives a text', () => {
  assert.equal(textDirection('Task 0, Mar 1'), 'ltr');
  assert.equal(textDirection('12 משימה abc'), 'rtl', 'digits are weak; the first strong letter decides');
  assert.equal(textDirection('٣ مهمة'), 'rtl');
  assert.equal(textDirection('12 - 5'), 'ltr', 'no strong letter: left to right, as browsers show it');
  assert.equal(textDirection(''), 'ltr');
  assert.equal(textDirection('\u2067שלום\u2069 abc'), 'ltr', 'an isolate is skipped');
});

test('brackets around Hebrew take its direction and mirror at odd levels', () => {
  assert.deepEqual(laid('אב (גד) ה', 'rtl'), { level: 1, levels: '111111111', visual: 'ה )דג( בא' });
  assert.equal(mirror(0x28), 0x29);
  assert.equal(mirror(0x29), 0x28);
  assert.equal(mirror(0x2264), 0x2265);
  assert.equal(mirror(0x41), undefined);
});

test('trailing white space goes to the paragraph level (L1) and explicit controls are honoured', () => {
  assert.equal(laid('abc  ', 'rtl').levels, '22211');
  assert.deepEqual(laid('\u202babc\u202c', 'ltr'), { level: 0, levels: '02220', visual: '\u202babc\u202c' }, 'Latin inside an RLE embedding stays left to right');
  assert.equal(laid('a\u202ebc\u202cd', 'ltr').visual.replace(/[\u202a-\u202e]/gu, ''), 'acbd', 'an override reverses Latin');
});
