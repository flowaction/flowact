// The rules of the basic UI kit as one CSS text, for `flowact/ui.css`: a page rendered on a server links it, so it is
// styled before any script runs. Prints it.
//   node tools/ui-sheet.mjs <internal entry of @flowact/ui, its src/internal.ts or built dist/internal.js>
// Nothing is listed by hand. Every module the entry reaches is loaded with one line added that hands over its top-level
// constants, private ones too, and those that hold rules are taken in the order the modules ran, so the tokens and the
// shared rules come before a component's own. Rules written anywhere but in a top-level constant are not seen:
// tools/one-package.test.mjs finds those in the source, and tools/check-one.mjs in the page of each component.
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** A selector or an at-rule before a block, and a declaration or another block in it. Text with `{name}` in it has neither. */
const RULE = /^[^{}]+\{[^{}]*[:{]/;

/** The CSS texts a constant holds: a text, a list of them, or a part with its `css`. */
export const cssOf = (value) => [Array.isArray(value) ? value : (value?.css ?? value)].flat().filter((text) => typeof text === 'string' && RULE.test(text));

/** The top-level rules of a CSS text, each with the blocks inside it. */
export function rulesOf(css) {
	const rules = [];
	let depth = 0;
	let from = 0;
	for (let at = 0; at < css.length; at++) {
		if (css[at] === '{') depth++;
		else if (css[at] === '}' && --depth === 0) {
			rules.push(css.slice(from, at + 1).trim());
			from = at + 1;
		}
	}
	if (depth !== 0 || css.slice(from).trim()) throw new Error(`not a list of rules: ${css.slice(0, 80)}`);
	return rules;
}

if (import.meta.main) {
	const held = [];
	globalThis.__flowactHeld = held;
	registerHooks({
		load(url, context, next) {
			const loaded = next(url, context);
			// What the kit takes from the package of the views is code; the rules there are for the boxes the views open.
			if (!url.startsWith('file:') || !loaded.source || /\/dom\/(src|dist)\//.test(url)) return loaded;
			const source = String(loaded.source);
			const names = [...source.matchAll(/^(?:export )?const (\w+)/gm)].map((m) => m[1]);
			return { ...loaded, source: `${source}\nglobalThis.__flowactHeld.push(${names.join(',')});\n` };
		},
	});
	await import(pathToFileURL(resolve(process.argv[2])).href);
	// Several constants hold the same rule, and only its first place counts.
	process.stdout.write(`${[...new Set(held.flatMap(cssOf).flatMap(rulesOf))].join('\n')}\n`);
}
