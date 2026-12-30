// The six icon sets of this package.
// Usage: node packages/theme/tools/icons.mjs --sets <lucide-static dir> <@tabler/icons dir> <@phosphor-icons/core dir> <@material-symbols/svg-400 dir> <bootstrap-icons dir>
// Writes src/icons/{line,line-bold,filled,weight,rounded,compact}.ts from the `package` folders of the npm tarballs
// unpacked outside the repo. The SVG files are read as text; no downloaded code runs. Raw files
// are not committed. The per-package copies flowact components hold are a separate tool (tools/icons.mjs there).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SETS = new URL('../src/icons/', import.meta.url).pathname;

/**
 * Semantic name: [lucide-static icon, @tabler/icons outline icon, @tabler/icons filled icon or null for the outline,
 * @phosphor-icons/core icon, @material-symbols/svg-400 rounded icon, bootstrap-icons icon].
 */
export const SOURCES = {
	'chevron-down': ['chevron-down', 'chevron-down', 'caret-down', 'caret-down', 'keyboard_arrow_down', 'chevron-down'],
	'chevron-up': ['chevron-up', 'chevron-up', 'caret-up', 'caret-up', 'keyboard_arrow_up', 'chevron-up'],
	'chevron-left': ['chevron-left', 'chevron-left', 'caret-left', 'caret-left', 'keyboard_arrow_left', 'chevron-left'],
	'chevron-right': ['chevron-right', 'chevron-right', 'caret-right', 'caret-right', 'keyboard_arrow_right', 'chevron-right'],
	'more-vertical': ['ellipsis-vertical', 'dots-vertical', 'dots-vertical', 'dots-three-vertical', 'more_vert', 'three-dots-vertical'],
	'more-horizontal': ['ellipsis', 'dots', 'dots', 'dots-three', 'more_horiz', 'three-dots'],
	x: ['x', 'x', 'circle-x', 'x', 'close', 'x-lg'],
	plus: ['plus', 'plus', 'circle-plus', 'plus', 'add', 'plus-lg'],
	minus: ['minus', 'minus', 'circle-minus', 'minus', 'remove', 'dash-lg'],
	check: ['check', 'check', 'circle-check', 'check', 'check', 'check-lg'],
	calendar: ['calendar', 'calendar', 'calendar', 'calendar-blank', 'calendar_today', 'calendar'],
	clock: ['clock', 'clock', 'clock', 'clock', 'schedule', 'clock'],
	search: ['search', 'search', 'search', 'magnifying-glass', 'search', 'search'],
	filter: ['funnel', 'filter', 'filter', 'funnel', 'filter_alt', 'funnel'],
	'sort-asc': ['arrow-up-narrow-wide', 'sort-ascending', null, 'sort-ascending', 'arrow_upward_alt', 'sort-up-alt'],
	'sort-desc': ['arrow-down-wide-narrow', 'sort-descending', null, 'sort-descending', 'arrow_downward_alt', 'sort-down'],
	'arrow-up': ['arrow-up', 'arrow-up', 'arrow-big-up', 'arrow-up', 'arrow_upward', 'arrow-up'],
	'arrow-down': ['arrow-down', 'arrow-down', 'arrow-big-down', 'arrow-down', 'arrow_downward', 'arrow-down'],
	'zoom-in': ['zoom-in', 'zoom-in', 'zoom-in', 'magnifying-glass-plus', 'zoom_in', 'zoom-in'],
	'zoom-out': ['zoom-out', 'zoom-out', 'zoom-out', 'magnifying-glass-minus', 'zoom_out', 'zoom-out'],
	reset: ['rotate-ccw', 'zoom-reset', null, 'arrow-counter-clockwise', 'restart_alt', 'arrow-counterclockwise'],
	today: ['locate-fixed', 'current-location', 'current-location', 'gps-fix', 'my_location', 'crosshair'],
	repeat: ['repeat', 'repeat', null, 'repeat', 'repeat', 'repeat'],
	settings: ['settings', 'settings', 'settings', 'gear', 'settings', 'gear'],
	'grip-vertical': ['grip-vertical', 'grip-vertical', null, 'dots-six-vertical', 'drag_indicator', 'grip-vertical'],
	trash: ['trash-2', 'trash', 'trash', 'trash', 'delete', 'trash'],
	pencil: ['pencil', 'pencil', 'pencil', 'pencil-simple', 'edit', 'pencil'],
	link: ['link', 'link', 'link', 'link', 'link', 'link-45deg'],
	alert: ['triangle-alert', 'alert-triangle', 'alert-triangle', 'warning', 'warning', 'exclamation-triangle'],
	info: ['info', 'info-circle', 'info-circle', 'info', 'info', 'info-circle'],
	maximize: ['maximize-2', 'arrows-maximize', null, 'arrows-out-simple', 'open_in_full', 'arrows-angle-expand'],
	download: ['download', 'download', 'download', 'download-simple', 'download', 'download'],
};
export const NAMES = Object.keys(SOURCES);

const num = (v) => Number(v);
/** One SVG element's attributes as an object. */
const attrsOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** The drawing elements of an SVG file's text, without the 24 x 24 bounding box path @tabler/icons puts first. */
function shapes(svg) {
	return [...svg.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*?)\/?>/g)]
		.map(([, tag, attrs]) => ({ tag, a: attrsOf(attrs) }))
		.filter((s) => !(s.tag === 'path' && s.a.stroke === 'none' && s.a.fill === 'none'));
}

const NUM = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?';
const START = new RegExp(`^\\s*m\\s*(${NUM})[\\s,]*(${NUM})[\\s,]*`);
/**
 * `d` starting with an absolute moveto. A path's first `m` is absolute, but joined after another path it would be
 * relative; the pairs after it stay relative linetos (`m6 6 12 12` is `M6 6l12 12`).
 */
export function absoluteStart(d) {
	const m = START.exec(d);
	if (!m) return d;
	const rest = d.slice(m[0].length);
	return `M${m[1]} ${m[2]}${rest && !/^[a-z]/i.test(rest) ? 'l' : ''}${rest}`;
}

/** Path data drawing the same stroke as one element. */
export function toPath({ tag, a }) {
	if (tag === 'path') return absoluteStart(a.d);
	if (tag === 'line') return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
	if (tag === 'polyline' || tag === 'polygon') {
		const p = a.points.trim().split(/[\s,]+/);
		const pairs = [];
		for (let i = 0; i < p.length; i += 2) pairs.push(`${p[i]} ${p[i + 1]}`);
		return `M${pairs.join('L')}${tag === 'polygon' ? 'z' : ''}`;
	}
	if (tag === 'circle' || tag === 'ellipse') {
		const rx = num(a.r ?? a.rx), ry = num(a.r ?? a.ry), cx = num(a.cx ?? 0), cy = num(a.cy ?? 0);
		return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
	}
	// rect
	const x = num(a.x ?? 0), y = num(a.y ?? 0), w = num(a.width), h = num(a.height);
	const rx = Math.min(num(a.rx ?? a.ry ?? 0), w / 2), ry = Math.min(num(a.ry ?? a.rx ?? 0), h / 2);
	if (!rx) return `M${x} ${y}h${w}v${h}h${-w}z`;
	return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}z`;
}

/** An outline icon as one path data string; a filled icon as `<path>` markup filled with the text color. */
const stroked = (svg) => shapes(svg).map(toPath).join('');
const filledMarkup = (svg) => shapes(svg).map((s) => `<path fill="currentColor" stroke="none" d="${toPath(s)}"/>`).join('');
/**
 * A filled icon drawn on its own grid (256, 960, or 16 units) as a nested `<svg viewBox>` filled with the text color,
 * so the path data stays as drawn. Even-odd fill rules carry over.
 */
export function boxedMarkup(svg) {
	const { viewBox } = attrsOf(/<svg\b([^>]*)>/.exec(svg)[1]);
	const paths = shapes(svg).map((s) => `<path${s.a['fill-rule'] ? ` fill-rule="${s.a['fill-rule']}"` : ''} d="${toPath(s)}"/>`);
	return `<svg viewBox="${viewBox}" fill="currentColor" stroke="none">${paths.join('')}</svg>`;
}

const version = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;

/**
 * A set file: the source line, then one `IconSet` export per set. The blank line after the header keeps the source and
 * copyright line in `dist`: without it the header is the leading comment of the `import type` the compiler erases.
 */
function setFile(source, sets) {
	const one = ({ name, constName, stroke, doc, icons }) => `
/** ${doc} */
export const ${constName}: IconSet = {
  name: '${name}',
${stroke === undefined ? '' : `  stroke: ${stroke},\n`}  icons: {
${NAMES.map((n) => `    '${n}': ${JSON.stringify(icons[n])},`).join('\n')}
  },
};
`;
	return `// Source: ${source}
// Generated by the icons tool (--sets); do not edit by hand.

import type { IconSet } from './names.ts';
${sets.map(one).join('')}`;
}

/** Writes the six set files from the unpacked `package` folders, in SOURCES column order. */
function writeSets(lucide, tabler, phosphor, material, bootstrap) {
	const lv = version(lucide), tv = version(tabler), pv = version(phosphor), mv = version(material), bv = version(bootstrap);
	const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
	const line = {}, bold = {}, filled = {}, light = {}, regular = {}, heavy = {}, rounded = {}, compact = {};
	for (const [n, [l, t, f, p, m, b]] of Object.entries(SOURCES)) {
		line[n] = stroked(read(lucide, `icons/${l}.svg`));
		bold[n] = stroked(read(tabler, `icons/outline/${t}.svg`));
		filled[n] = f ? filledMarkup(read(tabler, `icons/filled/${f}.svg`)) : bold[n];
		light[n] = boxedMarkup(read(phosphor, `assets/light/${p}-light.svg`));
		regular[n] = boxedMarkup(read(phosphor, `assets/regular/${p}.svg`));
		heavy[n] = boxedMarkup(read(phosphor, `assets/bold/${p}-bold.svg`));
		rounded[n] = boxedMarkup(read(material, `rounded/${m}.svg`));
		compact[n] = boxedMarkup(read(bootstrap, `icons/${b}.svg`));
	}
	const tablerSource = `(MIT, Copyright (c) 2020-2026 Paweł Kuna; license text in packages/theme/README.md)`;
	const files = {
		'line.ts': setFile(`lucide-static@${lv} icons/*.svg (ISC, Copyright (c) 2026 Lucide Icons and Contributors; icons derived from Feather: MIT, Copyright (c) 2013-present Cole Bemis; license text in packages/theme/README.md)`, [
			{ name: 'line', constName: 'line', stroke: 1.75, icons: line, doc: 'Thin rounded outline icons, the default set components draw without a theme.' },
		]),
		'line-bold.ts': setFile(`@tabler/icons@${tv} icons/outline/*.svg ${tablerSource}`, [
			{ name: 'line-bold', constName: 'lineBold', stroke: 2.25, icons: bold, doc: 'Heavier outline icons on a geometric grid.' },
		]),
		'filled.ts': setFile(`@tabler/icons@${tv} icons/filled/*.svg, icons/outline/*.svg where no filled icon exists ${tablerSource}`, [
			{ name: 'filled', constName: 'filled', stroke: 2, icons: filled, doc: 'Solid icons: carets for chevrons, circled marks for x, plus, minus, and check; outline where the source has no filled form.' },
		]),
		'weight.ts': setFile(`@phosphor-icons/core@${pv} assets/{light,regular,bold}/*.svg (MIT, Copyright (c) 2023 Phosphor Icons; license text in packages/theme/README.md)`, [
			{ name: 'weight-light', constName: 'weightLight', icons: light, doc: 'Soft geometric icons, light weight. Drawn as filled outlines, so the stroke token does not change them.' },
			{ name: 'weight', constName: 'weight', icons: regular, doc: 'Soft geometric icons, regular weight.' },
			{ name: 'weight-bold', constName: 'weightBold', icons: heavy, doc: 'Soft geometric icons, bold weight.' },
		]),
		'rounded.ts': setFile(`@material-symbols/svg-400@${mv} rounded/*.svg (Apache-2.0, Material Symbols by Google; license notice in packages/theme/README.md)`, [
			{ name: 'rounded', constName: 'rounded', icons: rounded, doc: 'Rounded icons at weight 400 on a 960-unit grid, drawn as filled outlines.' },
		]),
		'compact.ts': setFile(`bootstrap-icons@${bv} icons/*.svg (MIT, Copyright (c) 2019-2024 The Bootstrap Authors; license text in packages/theme/README.md)`, [
			{ name: 'compact', constName: 'compact', icons: compact, doc: 'Small icons drawn for a 16-unit grid, filled outlines.' },
		]),
	};
	for (const [file, text] of Object.entries(files)) writeFileSync(join(SETS, file), text);
	console.log(`lucide-static@${lv}, @tabler/icons@${tv}, @phosphor-icons/core@${pv}, @material-symbols/svg-400@${mv}, bootstrap-icons@${bv} -> ${Object.keys(files).join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const args = process.argv.slice(2);
	if (args[0] !== '--sets') throw new Error('usage: node packages/theme/tools/icons.mjs --sets <lucide> <tabler> <phosphor> <material> <bootstrap>');
	writeSets(...args.slice(1, 6));
}
