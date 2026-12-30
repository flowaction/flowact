// Writes the Unicode property range tables of @flowact/export from UCD data files kept outside the repo.
// Usage: node tools/ucd-tables.mjs <ucd dir> [--check]
// <ucd dir> holds the files of https://www.unicode.org/Public/18.0.0/ucd/ in their UCD layout (UCD_DIR when omitted).
// --check writes nothing and fails when a regenerated table differs from the committed one.
// Only code point ranges and their values reach the repo; the UCD files themselves are never committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSION = '18.0.0';
const OUT = new URL('../packages/export/src/unicode/', import.meta.url);

const LICENSE = `UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 1991-2026 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.`;

// UAX #9 Table 4: Bidi_Class long names (used by @missing lines) to the short names the data lines use.
const BIDI_CLASS = {
	Left_To_Right: 'L', Right_To_Left: 'R', Arabic_Letter: 'AL', European_Number: 'EN', European_Separator: 'ES',
	European_Terminator: 'ET', Arabic_Number: 'AN', Common_Separator: 'CS', Nonspacing_Mark: 'NSM', Boundary_Neutral: 'BN',
	Paragraph_Separator: 'B', Segment_Separator: 'S', White_Space: 'WS', Other_Neutral: 'ON', Left_To_Right_Embedding: 'LRE',
	Left_To_Right_Override: 'LRO', Right_To_Left_Embedding: 'RLE', Right_To_Left_Override: 'RLO', Pop_Directional_Format: 'PDF',
	Left_To_Right_Isolate: 'LRI', Right_To_Left_Isolate: 'RLI', First_Strong_Isolate: 'FSI', Pop_Directional_Isolate: 'PDI',
};

// UAX #14 Table 1: the Line_Break values, in the order the table's value index uses.
const LINE_BREAK = (
	'XX AI AK AL AP AS B2 BA BB BK CB CJ CL CM CP CR EB EM EX GL H2 H3 HH HL HY ID IN IS JL JT JV LF NL NS NU OP PO PR QU ' +
	'RI SA SG SP SY VF VI WJ ZW ZWJ'
).split(' ');

/** Data lines `<cp>[..<cp>] ; <field> ; ...` as [first, last, fields]; `@missing` lines when `missing` is set. */
export function records(text, { missing = false } = {}) {
	const out = [];
	for (const raw of text.split('\n')) {
		const line = missing ? raw.match(/^#\s*@missing:\s*(.*)$/)?.[1] : raw.replace(/#.*/, '');
		if (!line?.trim()) continue;
		const [range, ...fields] = line.split(';').map((f) => f.trim());
		const [first, last = first] = range.split('..').map((h) => parseInt(h, 16));
		out.push([first, last, fields]);
	}
	return out;
}

/** Value per code point as ascending [start, value] runs over 0..10FFFF, merging equal neighbours. */
function runs(values) {
	const out = [];
	values.forEach((v, cp) => {
		if (out.at(-1)?.[1] !== v) out.push([cp, v]);
	});
	return out;
}

/** Fills a code point array from records, later records winning. */
function fill(values, recs, value) {
	for (const [first, last, fields] of recs) values.fill(value(fields), first, last + 1);
	return values;
}

function bidiClass(file) {
	const values = new Array(0x110000).fill('L');
	fill(values, records(file, { missing: true }), ([name]) => BIDI_CLASS[name] ?? fail(`unknown Bidi_Class ${name}`));
	fill(values, records(file), ([name]) => (Object.values(BIDI_CLASS).includes(name) ? name : fail(`unknown Bidi_Class ${name}`)));
	return values;
}

const fail = (message) => {
	throw new Error(message);
};

/** Numbers as comma-separated base 36, the form `src/unicode/table.ts` reads. */
const pack = (numbers) => numbers.map((n) => n.toString(36)).join(',');

/** A range table: value names, then per run the start's distance from the previous start and the value's index. */
function rangeModule(values, names) {
	let at = 0;
	const data = runs(values).flatMap(([start, v]) => {
		const index = names.indexOf(v);
		if (index < 0) fail(`value ${v} is not in the name list`);
		const out = [start - at, index];
		at = start;
		return out;
	});
	return { names, data: pack(data) };
}

/** A pair table: per pair the first code point's distance from the previous one and the second's offset from the first. */
function pairModule(pairs) {
	let at = 0;
	return {
		data: pack(
			pairs.sort((a, b) => a[0] - b[0]).flatMap(([a, b]) => {
				const out = [a - at, b - a];
				at = a;
				return out;
			}),
		),
	};
}

/** The output design's default right-to-left ranges (scene.ts RTL_RANGES): every R, AL, AN and explicit control must lie in them or be Bidi_Control. */
const RTL_RANGES = [[0x590, 0x8ff], [0xfb1d, 0xfdff], [0xfe70, 0xfeff], [0x10800, 0x10fff], [0x1e800, 0x1efff]];

export const TABLES = [
	{
		out: 'bidi-class.ts',
		source: 'extracted/DerivedBidiClass.txt',
		doc: 'Bidi_Class of every code point (UAX #9 Table 4 short names), unassigned code points included.',
		build(file) {
			const values = bidiClass(file);
			values.forEach((v, cp) => {
				if (/^(R|AL|AN)$/.test(v) && !RTL_RANGES.some(([a, b]) => cp >= a && cp <= b) && !/\p{Bidi_Control}/u.test(String.fromCodePoint(cp))) {
					fail(`U+${cp.toString(16)} is ${v} outside the default right-to-left ranges; the left-to-right fast path in bidi.ts would skip it`);
				}
			});
			return { name: 'bidiClass', ...rangeModule(values, Object.values(BIDI_CLASS)) };
		},
	},
	{
		out: 'bidi-brackets.ts',
		source: 'BidiBrackets.txt',
		doc: 'Bidi_Paired_Bracket of each opening paired bracket (Bidi_Paired_Bracket_Type Open), as [open, close] pairs.',
		build(file) {
			const pairs = records(file).filter(([, , f]) => f[1] === 'o').map(([cp, , f]) => [cp, parseInt(f[0], 16)]);
			const close = records(file).filter(([, , f]) => f[1] === 'c');
			if (close.length !== pairs.length || !close.every(([cp, , f]) => pairs.some(([o, c]) => c === cp && o === parseInt(f[0], 16)))) {
				fail('BidiBrackets.txt: closing brackets do not mirror the opening ones');
			}
			return { name: 'bidiBrackets', ...pairModule(pairs) };
		},
	},
	{
		out: 'bidi-mirroring.ts',
		source: 'BidiMirroring.txt',
		doc: 'Bidi_Mirroring_Glyph: [character, mirrored character] pairs.',
		build(file) {
			return { name: 'bidiMirroring', ...pairModule(records(file).map(([cp, , f]) => [cp, parseInt(f[0], 16)])) };
		},
	},
	{
		out: 'joining-type.ts',
		source: 'ArabicShaping.txt',
		doc: 'Joining_Type of the code points ArabicShaping.txt lists; X for the rest, which are T when General_Category is Mn, Me or Cf and U otherwise.',
		build(file) {
			const names = ['X', 'R', 'L', 'D', 'C', 'U', 'T'];
			const values = fill(new Array(0x110000).fill('X'), records(file), ([, type]) => (names.includes(type) && type !== 'X' ? type : fail(`unknown Joining_Type ${type}`)));
			return { name: 'joiningType', ...rangeModule(values, names) };
		},
	},
	{
		out: 'line-break.ts',
		source: 'LineBreak.txt',
		doc: 'Line_Break of every code point (UAX #14 Table 1 short names), unassigned code points included.',
		build(file) {
			const names = [...LINE_BREAK];
			const known = (name) => (names.includes(name) ? name : fail(`unknown Line_Break ${name}`));
			const values = fill(fill(new Array(0x110000).fill('XX'), records(file, { missing: true }), ([v]) => known(v)), records(file), ([v]) => known(v));
			return { name: 'lineBreak', ...rangeModule(values, names) };
		},
	},
	{
		out: 'east-asian.ts',
		source: 'EastAsianWidth.txt',
		doc: 'E where East_Asian_Width is F, W or H (UAX #14 $EastAsian), N elsewhere, unassigned code points included.',
		build(file) {
			const value = ([v]) => (['F', 'W', 'H'].includes(v) ? 'E' : ['A', 'N', 'Na'].includes(v) ? 'N' : fail(`unknown East_Asian_Width ${v}`));
			const values = fill(fill(new Array(0x110000).fill('N'), records(file, { missing: true }), value), records(file), value);
			return { name: 'eastAsian', ...rangeModule(values, ['N', 'E']) };
		},
	},
];

function moduleText({ out, source, doc }, { name, names, data }) {
	const head = [
		`// Generated by tools/ucd-tables.mjs from UCD ${VERSION} ${source}. Do not edit; rerun the script.`,
		'//',
		...LICENSE.split('\n').map((l) => `// ${l}`.trimEnd()),
		'',
	];
	const body = names
		? [`import { rangeTable } from './table.ts';`, '', `export type ${name[0].toUpperCase()}${name.slice(1)} = ${names.map((n) => `'${n}'`).join(' | ')};`, '', `/** ${doc} */`, `export const ${name} = rangeTable<${name[0].toUpperCase()}${name.slice(1)}>('${names.join(' ')}', '${data}');`]
		: [`import { pairTable } from './table.ts';`, '', `/** ${doc} */`, `export const ${name} = pairTable('${data}');`];
	return `${[...head, ...body].join('\n')}\n`;
}

/** Reads `source` under `dir`, checking the UCD version in its first line. */
function read(dir, source) {
	const text = readFileSync(join(dir, source), 'utf8');
	const base = source.split('/').pop().replace('.txt', '');
	if (!text.startsWith(`# ${base}-${VERSION}.txt`)) fail(`${source} is not UCD ${VERSION}: ${text.split('\n')[0]}`);
	return text;
}

/** Regenerated module text per output file name. */
export function generate(dir, tables = TABLES) {
	return new Map(tables.map((t) => [t.out, moduleText(t, t.build(read(dir, t.source)))]));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2);
	const check = args.includes('--check');
	const dir = args.find((a) => !a.startsWith('--')) ?? process.env.UCD_DIR;
	if (!dir) {
		console.error(`usage: node tools/ucd-tables.mjs <ucd dir> [--check]  (files from https://www.unicode.org/Public/${VERSION}/ucd/: ${TABLES.map((t) => t.source).join(', ')})`);
		process.exit(2);
	}
	let stale = 0;
	for (const [file, text] of generate(dir)) {
		const url = new URL(file, OUT);
		let old = '';
		try {
			old = readFileSync(url, 'utf8');
		} catch {}
		if (old === text) continue;
		stale++;
		if (check) console.error(`${file}: differs from UCD ${VERSION}`);
		else writeFileSync(url, text);
	}
	console.log(`${TABLES.length} tables, ${check ? `${stale} stale` : `${stale} written`}`);
	if (check && stale) process.exit(1);
}
