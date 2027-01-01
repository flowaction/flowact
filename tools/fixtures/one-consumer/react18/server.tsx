// Writes the page with every example in its first HTML, and fails on any message of React.
import { readFileSync, writeFileSync } from 'node:fs';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { examples } from './examples';
import { Refs } from './refs';

const said: string[] = [];
let name = '';
console.error = console.warn = (...all: unknown[]) => void said.push(`${name}: ${all.join(' ').slice(0, 500)}`);
const html = [...examples, { name: 'refs', Example: () => <Refs report={() => {}} /> }].map((one) => {
  name = one.name;
  return `<div data-example="${name}">${renderToString(<StrictMode><one.Example /></StrictMode>, { identifierPrefix: name })}</div>`;
});
if (said.length) throw new Error(said.join('\n'));
if (examples.length < 100) throw new Error(`only ${examples.length} examples`);
writeFileSync('index.html', readFileSync('index.html', 'utf8').replace('<!--examples-->', () => html.join('\n')));
