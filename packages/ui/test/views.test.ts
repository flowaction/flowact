import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileDetail } from '../src/attachment.ts';
import { codeView } from '../src/code-block.ts';
import { fileRow } from '../src/file-upload.ts';
import { splitImage } from '../src/image.ts';
import { indicatorView } from '../src/indicator.ts';
import { progressView, type ProgressProps } from '../src/progress.ts';
import { promptBlocked, promptFile } from '../src/prompt-input.ts';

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

test('file status: one answer of the app reads the same in a FileUpload and a PromptInput', () => {
  const file = new File(['x'], 'a.txt');
  const upload = (status?: object) => {
    const { progress, error, note } = fileRow(file, { fileStatus: () => status });
    return [progress, error, note];
  };
  const prompt = (status?: object) => {
    const { state, progress } = promptFile(file, { fileStatus: () => status });
    return [state, progress, promptBlocked({ fileStatus: () => status }, '', [file], false)];
  };
  // The fields of 0.4. TypeScript lets them through in a union with `progress`.
  for (const old of [{ error: 'No connection', progress: 40 }, { done: true }]) for (const read of [upload, prompt]) assert.throws(() => read(old), /state: 'error', detail/);
  assert.deepEqual([upload(), prompt()], [[undefined, undefined, undefined], [undefined, undefined, false]]);
  assert.deepEqual([upload({ progress: 40 }), prompt({ progress: 40 })], [[40, undefined, undefined], ['uploading', 40, true]]);
  assert.deepEqual([upload({ progress: null }), prompt({ state: 'uploading' })], [[null, undefined, undefined], ['uploading', undefined, true]]);
  assert.deepEqual([upload({ state: 'processing' }), prompt({ state: 'processing' })], [[undefined, undefined, 'Processing'], ['processing', undefined, true]]);
  assert.deepEqual([upload({ state: 'done', progress: 100 }), prompt({ state: 'done' })], [[undefined, undefined, 'Uploaded'], ['done', undefined, false]]);
  assert.deepEqual([upload({ state: 'error' }), upload({ state: 'error', detail: 'No connection' })], [[undefined, 'Failed', undefined], [undefined, 'No connection', undefined]]);
});
