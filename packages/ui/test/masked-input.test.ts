import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskAttrs, maskText, unmaskText } from '../src/masked-input.ts';

test('mask: typed, pasted and half-typed text takes the shape of the mask', () => {
  for (const [text, mask, want] of [
    ['0212345678', '00-0000-0000', '02-1234-5678'],
    ['5551234', '+1 (000) 000', '+1 (555) 123'],
    ['+1 (5', '+1 (000) 000', '+1 (5'],
    ['+1 (', '+1 (000) 000', '+1 ('],
    ['12/31', '00-00', '12-31'],
    ['12', '00-00', '12'],
    ['12-', '00-00', '12-'],
    ['b7', '\\a-a0', 'a-b7'],
    ['', '000-00', ''],
  ] as const)
    assert.equal(maskText(text, mask), want, `${text} in ${mask}`);
  assert.equal(unmaskText('02-1234', '00-0000'), '021234');
});

test('mask: the pattern takes a full value only, and a mask of digits asks for the number keys', () => {
  const { pattern, inputMode } = maskAttrs('+1 (000) a-*');
  const full = new RegExp(`^(?:${pattern})$`, 'v');
  assert.ok(full.test('+1 (555) x-9'));
  assert.ok(!full.test('+1 (55'));
  assert.equal(inputMode, undefined);
  assert.equal(maskAttrs('00-00').inputMode, 'numeric');
});
