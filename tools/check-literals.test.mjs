import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { scanPackages, scanSource } from './check-literals.mjs';

test('Grid, Gantt, Scheduler, and Kanban keep every user-facing literal in messages.ts', () => {
	assert.deepEqual(scanPackages(), []);
});

test('copy is found in announcements, labels, button text, returned errors, and key-named labels', () => {
	const found = scanSource('x.ts', [
		"announce(`Filled ${n} cells`);",
		"b.textContent = 'Retry';",
		"el.setAttribute('aria-label', 'filter');",
		"el.setAttribute('aria-label', `${header} minimum`);",
		'return new Error(`"${text}" is not a number`);',
		"button('Delete', remove);",
		"const s = ok ? 'Undone.' : 'Redone.';",
		"const t = kind === 'undo' ? 'Undone.' : '';",
	].join('\n')).map((o) => o.line);
	assert.deepEqual(found, [1, 2, 3, 4, 5, 6, 7, 7, 8]);
});

test('code strings are not copy', () => {
	const src = [
		"import { x } from './grid.ts';",
		"el.className = 'fs-grid-cell fs-sel';",
		"if (e.key === 'Delete' || e.key === 'ArrowUp') go();",
		"el.querySelector('input, select, textarea');",
		"el.setAttribute('role', 'menuitem');",
		"style.textContent = `.fs-a{color:var(--fs-c)}`;",
		"el.style.transform = `translate(${x}px, ${y}px)`;",
		"throw new Error(`Column ${id} needs value or time`);",
		"type Op = 'starts with';",
		"const o = { 'aria-label': v, Total: 1 };",
		"if (k.startsWith('Arrow')) step();",
		"if (inputType.includes('Composition')) return;",
		"el.placeholder = unit === 'dayPeriod' ? '--' : '';",
		"el.textContent = 'item' in at ? when(at.item) : '';",
	].join('\n');
	assert.deepEqual(scanSource('x.ts', src), []);
});

test('a literal passed to a function that only throws it is not copy; one the function also returns is', () => {
	const src = [
		'const check = (v, what) => { if (v < 0) throw new RangeError(`${what} must be 0 or more`); return v; };',
		"check(gap, `node ${id} size`);",
		'function label(v, what) { if (v < 0) throw new RangeError(what); return what; }',
		"label(gap, 'node gap size');",
	].join('\n');
	assert.deepEqual(scanSource('x.ts', src).map((o) => o.line), [4]);
});

test('files in folders under src are scanned, and a messages.ts or a <name>-messages.ts there is not', () => {
	const root = mkdtempSync(join(tmpdir(), 'check-literals-'));
	try {
		mkdirSync(join(root, 'packages', 'x', 'src', 'view'), { recursive: true });
		writeFileSync(join(root, 'packages', 'x', 'src', 'index.ts'), "export const a = 1;\n");
		writeFileSync(join(root, 'packages', 'x', 'src', 'view', 'view.ts'), "el.textContent = 'Zoom in';\n");
		writeFileSync(join(root, 'packages', 'x', 'src', 'view', 'messages.ts'), "export const help = 'Arrow keys move';\n");
		writeFileSync(join(root, 'packages', 'x', 'src', 'view', 'bar-messages.ts'), "export const describe = 'Bars';\n");
		writeFileSync(join(root, 'packages', 'x', 'src', 'view', 'housemessages.ts'), "el.textContent = 'Not a messages file';\n");
		assert.deepEqual(scanPackages(['x'], root).map((o) => o.file), [join('packages', 'x', 'src', 'view', 'housemessages.ts'), join('packages', 'x', 'src', 'view', 'view.ts')]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

const TOOL = fileURLToPath(new URL('./check-literals.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', timeout: 30_000 });

test('an argument that is not a scanned package prints usage and exits 2', () => {
	for (const arg of ['.', 'nope']) {
		const r = run('grid', arg);
		assert.equal(r.status, 2, arg);
		assert.match(r.stderr, /^Usage: node tools\/check-literals\.mjs \[package \.\.\.\]/m, arg);
		assert.ok(r.stderr.includes(`"${arg}"`), arg);
		assert.doesNotMatch(r.stderr, /ENOENT/, arg);
		assert.equal(r.stdout, '', arg);
	}
});

test('no argument and a named package both scan and pass', () => {
	assert.equal(run().status, 0);
	const r = run('kanban');
	assert.equal(r.status, 0);
	assert.match(r.stdout, /^0 user-facing literals outside messages\.ts$/m);
});
