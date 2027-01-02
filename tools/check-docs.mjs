import { readFileSync, readdirSync, existsSync, globSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const LINK = /\]\(([^)\s]+)\)/g;
// The HTML a README needs for a light and a dark picture. A code span may show a tag, so spans are dropped first.
const TAG_LINK = /\b(?:src|srcset|href)="([^"\s]+)"/g;
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
/** What a visitor of the repository reads first is written in English only. A folder ends in a slash. */
export const ENGLISH = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'docs/accessibility-conformance.md', 'docs/compatibility.md', 'docs/gallery.md', 'docs/migration-0.5.md', 'docs/presets.md', '.github/', 'skills/'];
const SOURCE_COLS = ['Source'];
// The suite is app-independent; app names belong only in archived run records.
const APP_NAME = /flow-space/i;
const ARCHIVE = /(^|\/)archive\//;

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());

export function checkText(text, file, exists = existsSync) {
	const errors = [];
	const lines = text.split('\n');
	let fenced = false;
	let sourceCol = -1;
	lines.forEach((line, i) => {
		const at = `${file}:${i + 1}`;
		if (line.startsWith('```')) fenced = !fenced;
		if (line.includes('—')) errors.push(`${at}: em dash`);
		if (EMOJI.test(line)) errors.push(`${at}: emoji`);
		if (APP_NAME.test(line) && !ARCHIVE.test(file)) errors.push(`${at}: app-specific name outside an archive folder`);
		if (fenced) return;
		for (const [, target] of [...line.matchAll(LINK), ...line.replace(/`[^`]*`/g, '').matchAll(TAG_LINK)]) {
			if (/^[a-z]+:/.test(target) || target.startsWith('#')) continue;
			const path = decodeURIComponent(target.split('#')[0]);
			if (!exists(join(dirname(file), path))) errors.push(`${at}: broken link ${target}`);
		}
		if (!line.startsWith('|')) { sourceCol = -1; return; }
		const row = cells(line);
		if (sourceCol === -1 && !/^\|[\s:|-]+\|$/.test(line.trim())) {
			sourceCol = row.findIndex((c) => SOURCE_COLS.includes(c));
			if (sourceCol === -1) sourceCol = -2;
			return;
		}
		if (sourceCol < 0 || /^[\s:-]*$/.test(row.join(''))) return;
		const cell = row[sourceCol] ?? '';
		if (!/https?:\/\/|Unverified|\]\(|`/.test(cell)) errors.push(`${at}: source cell has no URL, path, or Unverified`);
	});
	return errors;
}

// Korean a package README may show: sample values the code reads or prints, such as IME text and the glyphs of a font.
const SAMPLES = { 'packages/time-editor/README.md': /오후/g, 'packages/export/README.md': /보고서|한글|세계|한|글/g };

/** The lines of `text` that hold Korean. */
export const koreanLines = (text, file) => text.split('\n').flatMap((l, i) => (HANGUL.test(l.replace(SAMPLES[file] ?? '', '')) ? [`${file}:${i + 1}: Korean text in an English page`] : []));

// A README on npm cannot follow a relative link out of its package, so it links to the file in the public repo.
const REPO_FILE = /https:\/\/(?:github\.com\/flowaction\/flowact\/(?:blob|tree)|raw\.githubusercontent\.com\/flowaction\/flowact)\/main\/([^\s)#]+)/g;
/** Links of a package README that its reader on npm cannot follow: out of the package, or to a file the repo does not hold. */
export const packageLinks = (text, file, exists) => text.split('\n').flatMap((l, i) => [
	...[...l.matchAll(/\]\((\.\.\/[^)]*)\)/g)].map(([, to]) => `${file}:${i + 1}: relative link ${to} leaves the package`),
	...[...l.matchAll(REPO_FILE)].filter(([, path]) => !exists(decodeURIComponent(path))).map(([url]) => `${file}:${i + 1}: broken link ${url}`),
]);

/** Lines that name a package of this workspace, which no app can import: npm has the one package, `flowact/gantt` and so on. */
export const workspaceNames = (text, file) => text.split('\n').flatMap((l, i) => [...l.matchAll(/(?<!--filter )@flowact\/[a-z-]+/g)].map(([name]) => `${file}:${i + 1}: ${name} is not a name an app can import`));

/** Korean lines in the ENGLISH pages and the package READMEs of `root`, links a package README cannot have, and workspace names where an app's code is shown. */
export function checkEnglish(root) {
	const files = ENGLISH.filter((p) => existsSync(join(root, p))).flatMap((p) => (p.endsWith('/')
		? readdirSync(join(root, p), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name)))
		: [p]));
	const read = (p) => readFileSync(join(root, p), 'utf8');
	const readmes = globSync('packages/*/README.md', { cwd: root });
	const skills = globSync('skills/*/SKILL.md', { cwd: root });
	const site = globSync('apps/site/src/content/docs/{*,guides/*}.mdx', { cwd: root });
	return [
		...[...files.filter((p) => /\.(md|ya?ml)$/.test(p)), ...readmes].flatMap((p) => koreanLines(read(p), p)),
		...readmes.flatMap((p) => packageLinks(read(p), p, (path) => existsSync(join(root, path)))),
		...[...readmes, ...skills, ...site].flatMap((p) => workspaceNames(read(p), p)),
	];
}

// pkgs/ is where `pnpm one:pack` assembles the package to publish; it holds a copy of README.md, whose relative
// links are addresses in the repository that npm rewrites, not paths inside the tarball.
const SKIP = new Set(['node_modules', 'fixtures', 'dist', 'archive', 'pkgs']);
// Build output written inside a source folder: the documentation site generates a reference page per heading of each
// package README into this one, because Starlight's loader reads src/content/docs and nowhere else. The pages are not
// documents of this repository, they are not in git, and their links are addresses on the site rather than paths on
// disk. The site's own test reads every link of the built site, which is the stronger check.
const GENERATED = /(^|\/)apps\/site\/src\/content\/docs\/reference$/;

// Dirents skip the per-entry stat, so symlinks are not followed and an entry deleted after readdir cannot throw.
export function mdFiles(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = join(dir, e.name);
		if (e.name.startsWith('.') || SKIP.has(e.name) || GENERATED.test(p)) return [];
		if (e.isDirectory()) return mdFiles(p);
		return e.isFile() && e.name.endsWith('.md') ? [p] : [];
	});
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const root = process.argv[2] ?? new URL('..', import.meta.url).pathname;
	const files = mdFiles(root);
	const errors = files.flatMap((f) => checkText(readFileSync(f, 'utf8'), relative(process.cwd(), f)));
	errors.push(...checkEnglish(root));
	for (const e of errors) console.error(e);
	console.log(`${files.length} files, ${errors.length} errors`);
	process.exit(errors.length ? 1 : 0);
}
