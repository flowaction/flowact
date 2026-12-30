// One README example alone on a page (`?name=Button`), for the flowact/ui.css checks of tools/check-one.mjs. A page of
// its own, because the rules a component adopts stay in the document and would hide what another one lacks.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { applyPreset } from 'flowact/theme';
import { plum } from 'flowact/theme/presets/plum';
import file from 'flowact/ui.css?url';

// What an app writes: a token of the kit, a rule with more weight than the kit's, and one of the same weight, which
// loses to the rules the script adds, as those come last.
const APP = ':root{--fs-primary:rgb(1, 2, 3)}body .fs-btn{letter-spacing:3px}.fs-btn{background-color:rgb(9, 9, 9)}';
// A value on its way between two looks would read as the old one.
const STILL = '*,*::before,*::after{transition:none!important;animation:none!important}';

const link = () => {
	const el = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: file });
	const loaded = new Promise((done, failed) => Object.assign(el, { onload: done, onerror: failed }));
	document.head.append(el);
	return loaded.then(() => el.sheet);
};
const style = (css) => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css })).sheet;

const before = await link();
const app = style(APP);
const after = await link();
style(STILL);
for (const sheet of [before, app, after]) sheet.disabled = true;

/** Every computed value of every element and of its ::before and ::after. */
function look() {
	const out = [];
	for (const el of document.querySelectorAll('html, body, body *')) {
		for (const pseudo of ['', '::before', '::after']) {
			const computed = getComputedStyle(el, pseudo || null);
			if (pseudo && computed.content === 'none') continue;
			out.push([`${el.localName}.${el.getAttribute('class') ?? ''}${pseudo}`, Object.fromEntries(Array.from(computed, (name) => [name, computed.getPropertyValue(name)]))]);
		}
	}
	return out;
}
function difference(a, b) {
	if (a.length !== b.length) return `${a.length} boxes became ${b.length}`;
	for (const [at, [name, was]] of a.entries()) for (const prop in was) if (b[at][1][prop] !== was[prop]) return `${name} ${prop}: ${was[prop]} became ${b[at][1][prop]}`;
}

/**
 * Compares the page without the file, which is the look of today, with the page that has it. Nothing runs in between, so
 * every difference comes from the file. Returns the differences, the adopted rules the file lacks, and the first button.
 */
window.checkSheet = () => {
	// A copy: the document's own list is live and empties with it.
	const adopted = [...document.adoptedStyleSheets];
	const problems = [];
	const buttons = {};
	const compare = (scene, was, sheets, script = true) => {
		for (const sheet of sheets) sheet.disabled = false;
		if (!script) document.adoptedStyleSheets = [];
		const found = difference(was, look());
		if (found) problems.push(`${scene}: ${found}`);
		for (const sheet of sheets) sheet.disabled = true;
		document.adoptedStyleSheets = adopted;
	};
	const scene = (name) => {
		const was = look();
		const button = document.querySelector('#root .fs-btn');
		if (button) buttons[name] = { background: getComputedStyle(button).backgroundColor, spacing: getComputedStyle(button).letterSpacing };
		compare(`${name}, file before the app's CSS`, was, [before]);
		compare(`${name}, file after the app's CSS`, was, [after]);
		compare(`${name}, file and no script`, was, [after], false);
	};
	scene('plain');
	app.disabled = false;
	scene('app');
	const undo = applyPreset(document.documentElement, plum);
	scene('app and preset');
	undo();
	app.disabled = true;
	const rules = (sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText);
	const inFile = new Set(rules(before));
	// The kit's rules all name one of its classes or tokens. The behaviour library adds a few of its own.
	const missing = [...new Set(adopted.map(rules).filter((all) => all.some((rule) => rule.includes('fs-'))).flat())].filter((rule) => !inFile.has(rule));
	return { problems, buttons, missing, adopted: adopted.length, preset: plum.name };
};

// A link of an example would leave the page.
addEventListener('click', (event) => event.target.closest?.('a[href]') && event.preventDefault());
const examples = import.meta.glob('../examples/*.tsx');
const { Example } = await examples[`../examples/${new URLSearchParams(location.search).get('name')}.tsx`]();
createRoot(document.getElementById('root')).render(createElement(Example));
