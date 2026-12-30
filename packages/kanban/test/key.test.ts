import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evenKeys, isOrderKey, keyBetween, keysBetween } from '@flowact/kanban';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const HEADS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random well-formed key built from the format, not from keyBetween. */
function randomKey(rand: () => number): string {
  const pick = (s: string) => s[Math.floor(rand() * s.length)] as string;
  const head = pick(rand() < 0.8 ? 'XYZabc' : HEADS);
  const width = head >= 'a' ? head.charCodeAt(0) - 96 : 91 - head.charCodeAt(0);
  let key = head;
  for (let i = 0; i < width; i++) key += pick(rand() < 0.3 ? '0z' : DIGITS);
  const frac = Math.floor(rand() * 4);
  for (let i = 0; i < frac; i++) key += pick(i === frac - 1 ? DIGITS.slice(1) : rand() < 0.3 ? '0z' : DIGITS);
  return key;
}

test('keyBetween is strictly between random pairs a < b, and between each key and the ends', () => {
  const rand = rng(1);
  for (let i = 0; i < 20_000; i++) {
    const x = randomKey(rand);
    const y = randomKey(rand);
    if (x === y) continue;
    const [a, b] = x < y ? [x, y] : [y, x];
    const k = keyBetween(a, b);
    assert.ok(a < k && k < b && isOrderKey(k), `${a} < ${k} < ${b}`);
    const before = keyBetween(null, a);
    const after = keyBetween(b, null);
    assert.ok(before < a && isOrderKey(before), `${before} < ${a}`);
    assert.ok(b < after && isOrderKey(after), `${b} < ${after}`);
  }
});

test('keysBetween returns n ascending keys inside the bounds', () => {
  const rand = rng(2);
  for (let i = 0; i < 500; i++) {
    const x = randomKey(rand);
    const y = randomKey(rand);
    if (x === y) continue;
    const [a, b] = x < y ? [x, y] : [y, x];
    const n = Math.floor(rand() * 40);
    const keys = keysBetween(rand() < 0.2 ? null : a, rand() < 0.2 ? null : b, n);
    assert.equal(keys.length, n);
    keys.forEach((k, j) => assert.ok(isOrderKey(k) && (j === 0 || (keys[j - 1] as string) < k)));
  }
  assert.ok(keysBetween('a0', 'a1', 100).every((k) => k.length <= 4), 'halving keeps 100 keys in a gap short');
});

test('evenKeys are ascending, well formed, and short', () => {
  const keys = evenKeys(10_000);
  keys.forEach((k, j) => assert.ok(isOrderKey(k) && (j === 0 || (keys[j - 1] as string) < k)));
  assert.equal(Math.max(...keys.map((k) => k.length)), 4);
});

test('malformed keys and reversed bounds throw', () => {
  for (const bad of ['', 'a', 'b0', 'a00', 'a0!', '!0', 'a0 ', 'Z']) {
    assert.equal(isOrderKey(bad), false, bad);
    assert.throws(() => keyBetween(bad, null), TypeError, bad);
  }
  assert.throws(() => keyBetween('a1', 'a0'), RangeError);
  assert.throws(() => keyBetween('a1', 'a1'), RangeError);
});

/** Inserts 10,000 keys at one place and checks the list stays sorted. Returns the max key length. */
function insertMany(where: (list: string[]) => number, seed: string[]): number {
  const list = seed.slice();
  let max = 0;
  for (let i = 0; i < 10_000; i++) {
    const at = where(list);
    const k = keyBetween(list[at - 1] ?? null, list[at] ?? null);
    list.splice(at, 0, k);
    max = Math.max(max, k.length);
  }
  for (let i = 1; i < list.length; i++) assert.ok((list[i - 1] as string) < (list[i] as string), `sorted at ${i}`);
  assert.equal(new Set(list).size, list.length);
  return max;
}

test('10,000 inserts at the front, the back, and one middle spot keep order', () => {
  const lengths = {
    front: insertMany(() => 0, []),
    back: insertMany((l) => l.length, []),
    middleAfterLeft: insertMany(() => 1, ['a0', 'a1']),
    middleBeforeRight: insertMany((l) => l.length - 1, ['a0', 'a1']),
  };
  console.log(`max key length after 10,000 inserts: ${JSON.stringify(lengths)}`);
  assert.ok(lengths.front <= 4 && lengths.back <= 4, 'ends grow with log62 n');
  assert.ok(lengths.middleAfterLeft <= 2500 && lengths.middleBeforeRight <= 2500, 'one spot grows about one digit per 5 inserts');
});
