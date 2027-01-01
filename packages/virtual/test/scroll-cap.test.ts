import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_EXTENT_PX, createScrollCap } from '@flowact/virtual';

const VIEW = 600;
const ROW = 32;
/** 1,000,000 rows of 32 px is 32,000,000 px: past what any browser lays out. */
const TALL = 1_000_000 * ROW;
/** 100,000 rows of 32 px is 3,200,000 px: inside every browser's reach. */
const SHORT = 100_000 * ROW;

const tall = (): ReturnType<typeof createScrollCap> => {
  const cap = createScrollCap();
  cap.resize(TALL, VIEW);
  return cap;
};

test('under the cap the canvas is the content and the element is the content position', () => {
  const cap = createScrollCap();
  cap.resize(SHORT, VIEW);
  assert.equal(cap.extent, SHORT);
  assert.equal(cap.offset, 0);
  // A reading is taken as it stands, so the caller never writes one back and never fights the element. Safari
  // gives a position past an end while it bounces, and -40 or past the end must survive the trip.
  for (const px of [0, 1, 37, 400, 999_999, SHORT - VIEW, SHORT - VIEW + 1000, 12.5, -40]) {
    cap.read(px);
    assert.equal(cap.element, px, `read(${px}) element`);
    assert.equal(cap.position, px, `read(${px}) position`);
    assert.equal(cap.offset, 0, `read(${px}) offset`);
  }
  for (const y of [0, 55, SHORT - VIEW, SHORT]) {
    cap.go(y);
    const want = Math.min(y, SHORT - VIEW);
    assert.equal(cap.element, want);
    assert.equal(cap.position, want);
    assert.equal(cap.offset, 0);
  }
});

test('over the cap the canvas stops at what a browser lays out', () => {
  assert.equal(tall().extent, MAX_EXTENT_PX);
});

test('over the cap a wheel step moves the content by its own distance, across every re-anchor', () => {
  const cap = tall();
  let anchors = 0;
  let before = cap.offset;
  for (let i = 1; i <= 100_000; i++) {
    cap.read(cap.element + 100);
    assert.equal(cap.position, i * 100, `step ${i}`);
    if (cap.offset !== before) anchors++;
    before = cap.offset;
  }
  // The point of the scheme: the bar is re-anchored now and then, and the content never notices.
  assert.ok(anchors > 0, 'the bar was never re-anchored, so the test proves nothing');
});

test('over the cap the last row is reached by going to it, by the bar, and by one step past the end', () => {
  const last = TALL - VIEW;
  const cap = tall();
  cap.go(last);
  assert.equal(cap.position, last);
  assert.equal(cap.element, MAX_EXTENT_PX - VIEW);

  const bar = tall();
  bar.read(MAX_EXTENT_PX - VIEW);
  assert.equal(bar.position, last);

  const step = tall();
  step.go(last - 10);
  step.read(step.element + 1000);
  assert.equal(step.position, last);
  assert.equal(step.element, MAX_EXTENT_PX - VIEW);
});

test('over the cap the first row is reached again by the bar and by stepping back', () => {
  const cap = tall();
  cap.go(TALL - VIEW);
  cap.read(0);
  assert.equal(cap.position, 0);
  assert.equal(cap.element, 0);

  const step = tall();
  step.go(500);
  step.read(step.element - 4000);
  assert.equal(step.position, 0);
  assert.equal(step.element, 0);
  assert.equal(step.offset, 0);
});

test('over the cap the bar stands within a hundredth of its travel from the content, and never leaves it', () => {
  const cap = tall();
  const maxElement = MAX_EXTENT_PX - VIEW;
  const maxContent = TALL - VIEW;
  const check = (what: string): void => {
    assert.ok(cap.element >= 0 && cap.element <= maxElement, `${what}: element ${cap.element} outside the bar`);
    const belongs = (cap.position * maxElement) / maxContent;
    assert.ok(Math.abs(cap.element - belongs) <= maxElement / 100 + 1, `${what}: bar at ${cap.element}, content says ${belongs}`);
  };
  for (let i = 0; i < 20_000; i++) {
    cap.read(cap.element + (i % 7 === 0 ? -240 : 400));
    check(`step ${i}`);
  }
  for (const px of [0, 1, 1000, maxElement / 3, maxElement / 2, maxElement - 1, maxElement]) {
    cap.read(px);
    check(`bar to ${px}`);
  }
});

test('over the cap a drag of the bar lands where the bar points', () => {
  const cap = tall();
  cap.read((MAX_EXTENT_PX - VIEW) / 2);
  assert.ok(Math.abs(cap.position - (TALL - VIEW) / 2) <= 1, `half the bar is ${cap.position}, wanted ${(TALL - VIEW) / 2}`);
});

test('a content that shrinks under the cap puts the rows back at their own places', () => {
  const cap = tall();
  cap.go(TALL / 2);
  assert.notEqual(cap.offset, 0);
  const was = cap.position;
  cap.resize(SHORT, VIEW);
  assert.equal(cap.offset, 0);
  assert.equal(cap.extent, SHORT);
  assert.equal(cap.element, cap.position);
  // Pulled in here: the element's own place may still fit the shorter canvas, and then no scroll event says so.
  assert.equal(cap.position, Math.min(was, SHORT - VIEW));
});

test('a hidden element is never read, so the place it comes back to survives', () => {
  for (const extent of [SHORT, TALL]) {
    const cap = createScrollCap();
    cap.resize(extent, VIEW);
    cap.go(2000);
    const { position, element, offset } = cap;
    // Hiding the element: the caller stops reading it and tells the cap the scrollport is gone.
    cap.resize(extent, 0);
    // Showing it again, with the scrollport back and the element where the browser put it back.
    cap.resize(extent, VIEW);
    assert.equal(cap.position, position, `extent ${extent} position`);
    assert.equal(cap.element, element, `extent ${extent} element`);
    assert.equal(cap.offset, offset, `extent ${extent} offset`);
  }
});

test('a viewport taller than the content leaves nothing to scroll', () => {
  const cap = createScrollCap();
  cap.resize(10 * ROW, VIEW);
  cap.go(500);
  assert.equal(cap.position, 0);
  assert.equal(cap.element, 0);
  assert.equal(cap.offset, 0);
});

test('with the cap off the canvas is the content and no item moves, however long the content is', () => {
  const cap = createScrollCap(Number.POSITIVE_INFINITY);
  cap.resize(TALL, VIEW);
  assert.equal(cap.extent, TALL);
  for (const px of [0, 1, 400, 20_000_000, TALL - VIEW, TALL]) {
    cap.read(px);
    assert.equal(cap.element, px);
    assert.equal(cap.position, px);
    assert.equal(cap.offset, 0);
  }
  cap.go(TALL - VIEW);
  assert.equal(cap.element, TALL - VIEW);
  assert.equal(cap.offset, 0);
  assert.throws(() => createScrollCap(0), RangeError);
  assert.throws(() => createScrollCap(Number.NaN), RangeError);
});

test('NaN is refused and a negative viewport counts as none, as a scroll axis reads them', () => {
  const cap = tall();
  assert.throws(() => cap.read(Number.NaN), RangeError);
  assert.throws(() => cap.go(Number.NaN), RangeError);
  assert.throws(() => cap.resize(Number.NaN, VIEW), RangeError);
  assert.throws(() => cap.resize(TALL, Number.NaN), RangeError);
  assert.throws(() => cap.resize(-1, VIEW), RangeError);
  // A grid that is not on screen yet reports no height, and its header rows make that negative.
  cap.resize(TALL, -64);
  assert.equal(cap.extent, MAX_EXTENT_PX);
  cap.go(TALL);
  assert.equal(cap.position, TALL);
});

test('the wheel reaches the last item, and the first, from a place a drag left near the end', () => {
  const cap = tall();
  const end = MAX_EXTENT_PX - VIEW;
  cap.read(end - 5000);
  for (let k = 0; k < 20; k++) cap.read(Math.min(end, cap.element + 1000));
  assert.ok(TALL - VIEW - cap.position < 1, `${TALL - VIEW - cap.position} px short`);
  cap.read(5000);
  for (let k = 0; k < 20; k++) cap.read(Math.max(0, cap.element - 1000));
  assert.ok(cap.position < 1, `${cap.position} px short`);
});
