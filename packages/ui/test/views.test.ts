import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileDetail } from '../src/attachment.ts';
import { codeView } from '../src/code-block.ts';
import { splitImage } from '../src/image.ts';
import { indicatorView } from '../src/indicator.ts';
import { progressView, type ProgressProps } from '../src/progress.ts';

test('code: a tag without an end and a comment do not run into the next line', () => {
  const lines = codeView({ code: '', html: '<b>one<br>\ntwo<img src="a.png">\n<!-- > -->three<i/>\nfour</b>' } as never).lines as unknown as readonly { html?: string }[];
  assert.deepEqual(lines.map((line) => line.html?.trimEnd()), ['<b>one<br></b>', '<b>two<img src="a.png"></b>', '<b><!-- > -->three<i/></b>', '<b>four</b>']);
});

test('file size: rounding moves on to the next unit', () => {
  const size = (bytes: number) => fileDetail({ name: 'a.txt', size: bytes });
  assert.deepEqual([999, 1000, 999_499, 999_999, 1_200_000, 999_960_000].map(size), ['TXT, 999 B', 'TXT, 1 KB', 'TXT, 999 KB', 'TXT, 1 MB', 'TXT, 1.2 MB', 'TXT, 1 GB']);
});

test('progress: a value that is not there yet reads as unknown, not as NaN%', () => {
  assert.equal(progressView({ label: 'Upload', value: undefined } as unknown as ProgressProps).text, '');
});

test('indicator: a count of 0 hides the mark, also as a text, and a dot stays', () => {
  assert.deepEqual([0, '0', 3, undefined].map((count) => indicatorView(count === undefined ? {} : { count }).shown), [false, false, true, true]);
});

test('image: role and aria-label describe the same element', () => {
  assert.deepEqual(splitImage({ role: 'presentation', 'aria-label': 'x', id: 'y' }), { img: { role: 'presentation', 'aria-label': 'x' }, root: { id: 'y' } });
});
