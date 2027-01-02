// What docs/accessibility-conformance.md says of the default texts, the styles and the scripts, read from the source:
// WCAG 1.3.3 (no text tells a person to find something by how it looks or sounds), 3.2.4 (one name for one thing),
// 2.3.1 (nothing flashes more than three times a second), 1.3.4 (orientation) and 2.5.1 (two fingers).
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const root = new URL('../', import.meta.url).pathname;
const files = (pattern) => globSync(pattern, { cwd: root }).sort();
const sources = files('packages/*/src/**/*.{ts,tsx,vue,svelte}').map((file) => ({ file, text: readFileSync(root + file, 'utf8') }));

/** The default text tables of every package, by package and table name. */
const tables = new Map();
for (const file of [...files('packages/{chart,gantt,graph,grid,kanban,scheduler,time-editor,timeline-view,ui}/src/index.ts'), 'packages/ui/src/internal.ts'])
	for (const [name, table] of Object.entries(await import(root + file))) if (/MESSAGES$/.test(name)) tables.set(`${file.split('/')[1]} ${name}`, table);

/** Every text a source file writes, where comments and types are not texts. */
function texts({ file, text }) {
	const out = [];
	const visit = (node) => {
		if (ts.isTypeNode(node) || ts.isImportDeclaration(node)) return;
		if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) out.push(node.text);
		ts.forEachChild(node, visit);
	};
	visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
	return out;
}

test('no default text tells a part by its shape, color, size, sound or place alone', () => {
	const all = new Set(sources.filter(({ file }) => /messages\.ts$/.test(file)).flatMap(texts));
	for (const [name, table] of tables) if (name.startsWith('ui ')) for (const value of Object.values(table)) for (const text of texts({ file: 'x.ts', text: `(${typeof value === 'string' ? JSON.stringify(value) : value})` })) all.add(text);
	assert.ok(all.size > 700, `${all.size} texts were read`);
	// Read one by one: arrow keys, the far end of a scale, a value against its target, a place given in pixels, the sides nodes are lined up at, and actions and values that a direction or a color is the name of.
	const KNOWN = /(left and right|up and down) arrows|at or above target$|^ from the top$|Left and Right move it|from the top lane|(row|and) above|(above the max|below the min)imum|^Below |left (out|as it is)|^(Move |Pin to )?(left|right)$|^(left|right|top|bottom)( edges?)?$|^(Pick a |Choose a )?color( mode| value| from the screen)?$/gi;
	const SENSES = /\b(left|right|above|below|beside|top|bottom|upper|lower|corner|round|square|circle|triangle|icon|red|green|blue|yellow|orange|gray|grey|colou?r(?:ed)?|bold|big|small|sound|beep|hear)\b/i;
	assert.deepEqual([...all].filter((text) => SENSES.test(text.replace(KNOWN, ''))).sort(), []);
});

/** The keys that name one thing wherever they stand. Another key that two tables share, such as `add`, names two things. */
const SAME = ['save', 'cancel', 'close', 'retry', 'selected', 'table', 'noValue', 'moveUp', 'moveDown', 'readOnly', 'cannotDrop', 'history'];

test('the same action and the same state have one name in every view and in the basic UI', () => {
	const faults = [];
	for (const key of SAME) {
		const said = [...tables].filter(([, table]) => key in table).map(([name, { [key]: value }]) => [name, typeof value === 'function' ? value(key === 'history' ? 'undo' : 'x') : value]);
		assert.ok(said.length > 1, `${key} is in ${said.length} table`);
		if (new Set(said.map(([, text]) => text)).size > 1) faults.push(`${key}: ${said.map((one) => one.join(' ')).join(', ')}`);
	}
	assert.deepEqual(faults, []);
});

test('no motion in the styles runs more than three times a second', () => {
	const css = sources.map(({ text }) => text).join('\n');
	const names = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name));
	const fast = [];
	const timed = new Set();
	for (const [whole, rule] of css.matchAll(/animation(?:-duration)?:([^;}`'"]+)/g)) {
		const time = /([\d.]+)(ms|s)\b/.exec(rule);
		if (!time) continue;
		for (const name of names) if (rule.split(' ').includes(name)) timed.add(name);
		if (Number(time[1]) * (time[2] === 's' ? 1000 : 1) < 1000 / 3) fast.push(whole);
	}
	assert.deepEqual([...names].filter((name) => !timed.has(name)), [], 'keyframes whose time was not found');
	assert.deepEqual(fast, []);
});

test('no style and no script asks how the screen is turned', () => {
	assert.deepEqual(sources.filter(({ text }) => /@media[^{]*\borientation|screen\.orientation|orientationchange/.test(text)).map(({ file }) => file), []);
});

test('only the charts read two fingers at once', () => {
	// A chart's fingers are pointers it counts itself, in one file; nothing else reads a touch list or a gesture event.
	assert.deepEqual(sources.filter(({ text }) => /\bwatchPinch\(/.test(text)).map(({ file }) => file), ['packages/chart/src/chart.ts', 'packages/chart/src/parts/pinch.ts', 'packages/chart/src/plot/zoom.ts']);
	assert.deepEqual(sources.filter(({ text }) => /\.(t|targetT|changedT)ouches\b|\bgesture(start|change|end)\b/.test(text)).map(({ file }) => file), []);
});
