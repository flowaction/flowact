// The logic of the examples with a phone number and a QR code, without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countries, leavePhone, movePhone, startPhone, typePhone } from '../src/outside/phone.ts';
import { qrImage, webAddress } from '../src/outside/qr.ts';

globalThis.document ??= { activeElement: null };
const box = () => ({
  value: '',
  selectionStart: null,
  error: '',
  setCustomValidity(text) { this.error = text; },
  setSelectionRange(at) { this.caret = at; },
});
/** Types one letter after the other at the end. */
const typed = (text, phone, input = box()) => {
  for (const letter of text) {
    input.value = phone.text + letter;
    phone = typePhone(input, phone);
  }
  return { phone, input };
};

test('a number shapes itself and becomes one E.164 text once it is whole', () => {
  const { phone, input } = typed('01012345678', startPhone('', 'KR'));
  assert.deepEqual(phone, { country: 'KR', text: '010-1234-5678', value: '+821012345678' });
  assert.equal(input.error, '');
  const part = typed('0101', startPhone('', 'KR'));
  assert.equal(part.phone.value, '');
  assert.equal(part.input.error, 'Enter the whole phone number.');
});

test('a pasted number with its plus sets the country, and one without keeps it', () => {
  const input = Object.assign(box(), { value: '+44 20 7946 0958' });
  const phone = typePhone(input, startPhone('', 'KR'));
  assert.deepEqual([phone.country, phone.value], ['GB', '+442079460958']);
  input.value = '(213) 373-4253';
  assert.equal(typePhone(input, startPhone('', 'US')).value, '+12133734253');
});

test('a bracket can be deleted, and leaving the box shapes what is left', () => {
  const { phone } = typed('2133', startPhone('', 'US'));
  assert.equal(phone.text, '(213) 3');
  const input = box();
  let next = phone;
  for (let left = phone.text.length - 1; left >= 4; left -= 1) {
    input.value = phone.text.slice(0, left);
    next = typePhone(input, next);
    assert.equal(next.text, phone.text.slice(0, left));
  }
  assert.equal(leavePhone(input, { ...next, text: '2133734253' }).text, '(213) 373-4253');
});

test('the caret stays behind the digit it was behind', () => {
  const phone = startPhone('+12133734253', 'US');
  const input = Object.assign(box(), { value: '(2913) 373-4253', selectionStart: 3 });
  globalThis.document = { activeElement: input };
  const next = typePhone(input, phone);
  assert.equal(next.text.slice(0, input.caret).replace(/\D/g, ''), '29');
});

test('another country keeps the digits, and nothing else is taken for a country', () => {
  const input = box();
  const phone = startPhone('+442079460958', 'KR');
  assert.equal(phone.country, 'GB');
  assert.equal(movePhone(input, phone, 'US').country, 'US');
  assert.equal(movePhone(input, phone, 'XX'), phone);
  assert.equal(movePhone(input, phone, null), phone);
});

test('countries: in the language of the page, the preferred ones on top, only the allowed ones', () => {
  const rows = countries({ locale: 'de', preferred: ['KR'], only: ['KR', 'DE', 'AT'] });
  assert.deepEqual(rows.map((row) => row.label), ['Südkorea (KR) +82', undefined, 'Deutschland (DE) +49', 'Österreich (AT) +43']);
  assert.ok(countries().length > 200);
});

test('a QR code is an image with a light ground, and only an address of the web is a link', () => {
  const svg = decodeURIComponent(qrImage('https://example.com/?a=1&b=2').slice('data:image/svg+xml,'.length));
  assert.match(svg, /^<svg [^>]+><rect fill="white"/);
  assert.equal(qrImage('x'.repeat(5000)), undefined);
  assert.equal(webAddress(' https://example.com/a '), 'https://example.com/a');
  for (const text of ['javascript:alert(1)', 'data:text/html,x', 'example', '']) assert.equal(webAddress(text), undefined);
});
