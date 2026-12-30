// The bill of materials of the packed package, as CycloneDX 1.6 JSON, built from what is really in the
// tarball. `npm sbom` reads the installed dependency tree, and this package has none: the workspace packages
// and @ui-sdk travel inside it, so npm answers with zero components (measured, npm 12.0.1, 2026-12-26).
// Three kinds of component:
//   p/<slot>/   a package of this repository, at the one version
//   v/<name>/   a package tools/vendor.mjs copied in, at its own version and licence
//   Source:     outside code or data copied into one of our files, as that file's first lines record it
// No timestamp and no serial number, so the same package always packs to the same bytes.
import { loadAllowlist } from './check-deps.mjs';

/** The file the assembled package carries it in. */
export const BOM = 'sbom.cdx.json';

/** The SPDX ids this repository knows (tools/license-allowlist.txt). Any other licence text stays as written. */
const SPDX = loadAllowlist(new URL('license-allowlist.txt', import.meta.url).pathname).dev;

/** `Source: <ref> <rest>` in a comment. A word that ends in `Source:`, such as a `gridSource:` property, is not one. */
const SOURCE = /(?:^|[^A-Za-z])Source:[ \t]*(\S+)([^\n]*)/g;
/** `name@version` or `@scope/name@version`, the form CONTRIBUTING.md asks for. */
const NAMED = /^(@[^/@]+\/[^/@]+|[^@/][^/@]*)@([\w.][\w.+-]*)$/;
/** The files a `Source:` line can be in: the sources this package carries. */
const SRC = /^p\/[^/]+\/src\/.*\.(?:[cm]?[jt]sx?|svelte)$/;

/** The CycloneDX licences of a licence text: an SPDX id when the allowlist knows one of its parts, else the text. */
export function licensesOf(text) {
	if (!text) return undefined;
	const id = text.split(/[,;]/).find((part) => SPDX.has(part.trim()))?.trim();
	return [{ license: id ? { id } : { name: text.trim() } }];
}

const dirsIn = (files, top) => [...new Set(files.filter((f) => f.startsWith(`${top}/`)).map((f) => f.split('/').slice(0, 2).join('/')))].sort();

/**
 * The components of the package in `files`. `read` gives a file's text, `vendored` is what tools/vendor.mjs
 * copied in ({ name, version, license, dir }). The version and licence of the parts are the package's own.
 */
export function components({ files, read, vendored }) {
	const { version, license } = JSON.parse(read('package.json'));
	const inner = dirsIn(files, 'p').map((dir) => ({
		type: 'library',
		'bom-ref': dir,
		name: `@flowact/${dir.slice(2)}`,
		version,
		licenses: licensesOf(license),
		description: `A package of this repository, in ${dir}/.`,
	}));
	const copied = vendored.map((v) => ({
		type: 'library',
		'bom-ref': v.dir.replace(/\/$/, ''),
		name: v.name,
		version: v.version,
		purl: `pkg:npm/${v.name.replace('@', '%40')}@${v.version}`,
		licenses: licensesOf(v.license),
		description: `Copied in with its licence file, in ${v.dir.replace(/\/$/, '')}/.`,
	}));
	// One component per source, with every file that copied from it. No purl: not every source is an npm package.
	const sources = new Map();
	for (const file of files.filter((f) => SRC.test(f)).sort()) {
		for (const [, ref, rest] of read(file).matchAll(SOURCE)) {
			const named = NAMED.exec(ref);
			const key = `source:${ref}`;
			const seen = sources.get(key);
			if (seen) seen.properties.push({ name: 'flowact:file', value: file });
			else
				sources.set(key, {
					type: 'library',
					'bom-ref': key,
					name: named ? named[1] : ref,
					...(named && { version: named[2] }),
					licenses: licensesOf(/\(([^)]*)\)/.exec(rest)?.[1]),
					description: 'Code or data copied into files of this package.',
					properties: [{ name: 'flowact:file', value: file }],
				});
		}
	}
	return [...inner, ...copied, ...sources.values()];
}

/** The CycloneDX document for the package in `files`. */
export function buildBom({ files, read, vendored }) {
	const { name, version, license } = JSON.parse(read('package.json'));
	return {
		bomFormat: 'CycloneDX',
		specVersion: '1.6',
		version: 1,
		metadata: { component: { type: 'library', 'bom-ref': `${name}@${version}`, name, version, purl: `pkg:npm/${name}@${version}`, licenses: licensesOf(license) } },
		components: components({ files, read, vendored }),
	};
}

/**
 * What the SBOM in the tarball leaves out or claims wrongly. `files` are the paths in the tarball, `read`
 * gives one of them, `vendored` is what was copied in. Built again from the tarball and compared, so a stale
 * document, a package copied in without a record, and a component naming nothing in the tarball all show up.
 */
export function bomProblems({ files, read, vendored }) {
	if (!files.includes(BOM)) return [`${BOM} is not in the tarball`];
	const bom = JSON.parse(read(BOM));
	const { version } = JSON.parse(read('package.json'));
	const problems = dirsIn(files, 'v')
		.filter((dir) => !vendored.some((v) => v.dir.replace(/\/$/, '') === dir))
		.map((dir) => `${BOM}: the package copied to ${dir}/ is recorded nowhere`);
	if (bom.metadata?.component?.version !== version) problems.push(`${BOM} is for version ${bom.metadata?.component?.version}, which is not the packed ${version}`);
	const have = new Map((bom.components ?? []).map((c) => [c['bom-ref'], c]));
	const want = components({ files, read, vendored });
	for (const c of want) {
		const got = have.get(c['bom-ref']);
		if (!got) problems.push(`${BOM} does not name ${c.name}${c.version ? ` ${c.version}` : ''}, which is in ${c['bom-ref']}`);
		else if (JSON.stringify(got) !== JSON.stringify(c)) problems.push(`${BOM} ${c['bom-ref']}: ${JSON.stringify(got)} is not what the tarball holds, ${JSON.stringify(c)}`);
	}
	for (const ref of have.keys()) if (!want.some((c) => c['bom-ref'] === ref)) problems.push(`${BOM} names ${ref}, which is not in the tarball`);
	return problems;
}
