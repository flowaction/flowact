import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrived } from '../src/outside/answer.ts';
import { suite } from './ui-kit-suite.mjs';
import * as page from './ui-kit/answer.mjs';

test('what is half there at the end of an answer waits', () => {
  for (const [text, shown] of [
    ['One', 'One'],
    ['One\n\n| A | B', 'One\n'],
    ['One\n\n| A | B |\n', 'One\n'],
    ['One\n\n| A | B |\n| --- | -', 'One\n'],
    ['| A |', ''],
    ['| A | B |\n| --- | --- |\n', '| A | B |\n| --- | --- |\n'],
    ['| A | B |\n| --- | --- |\n| 1', '| A | B |\n| --- | --- |\n| 1'],
    ['See [the or', 'See '],
    ['See [the order](https://exa', 'See '],
    ['See [the order](https://example.com)', 'See [the order](https://example.com)'],
    ['```\n| a | [x', '```\n| a | [x'],
  ])
    assert.equal(arrived(text), shown, JSON.stringify(text));
});

suite('answer', page);
