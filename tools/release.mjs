// The release: one package, one tarball. Builds the workspace packages, assembles them into `flowact`
// (tools/one-package.mjs), reads what a buyer's review reads (source, SBOM, licences, closed peer ranges) and
// hands that one file to npm. Without --publish it stops at `npm publish --dry-run`, so the whole path can be
// rehearsed without releasing anything.
//   node tools/release.mjs             the rehearsal, what `pnpm release:rehearse` ends with
//   node tools/release.mjs --publish   what .github/workflows/release.yml runs, by hand, on a v* tag
// The gates come first and are not this tool's job: the browser suite, `pnpm check:one`, and the same check at
// the lowest version of every peer range. The workflow runs them as the jobs this one needs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE, REPO, packOne } from './one-package.mjs';
import { BOM, bomProblems } from './sbom.mjs';

/** A test file, which no release ships. */
const TEST = /(^|\/)(?:test|tests|__tests__)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/;
const DEPS = ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies'];

/** What the tarball must not go out without, or with, given the paths in it and its manifest. */
export function tarballProblems(files, manifest) {
	const problems = [];
	for (const f of ['LICENSE', 'NOTICE', 'README.md', 'package.json', BOM]) if (!files.includes(f)) problems.push(`no ${f}`);
	for (const f of files.filter((p) => TEST.test(p))) problems.push(`ships test file ${f}`);
	for (const field of DEPS) for (const [n, v] of Object.entries(manifest[field] ?? {})) if (String(v).startsWith('workspace:')) problems.push(`${field} ${n} is still ${v}`);
	if (manifest.private) problems.push('still private');
	if (!manifest.description) problems.push('no description');
	if (!manifest.license) problems.push('no license');
	if (manifest.repository?.url !== `git+${REPO}.git`) problems.push(`repository is ${JSON.stringify(manifest.repository)}, not git+${REPO}.git`);
	for (const [n, range] of Object.entries(manifest.peerDependencies ?? {})) if (!range.includes('<')) problems.push(`the peer range of ${n} is ${range}, which has no upper bound`);
	return problems;
}

/** What npm is run with. Nothing leaves this machine without --publish, and provenance comes with it. */
export const publishArgs = (file, publish) => ['publish', file, '--access', 'public', ...(publish ? ['--provenance'] : ['--dry-run'])];

/** Packs the one package, reads it, and publishes it or rehearses the publish. */
export function release({ publish = false, tag = process.env.GITHUB_REF_NAME, dest } = {}) {
	const packed = packOne(dest);
	const dir = join(dirname(packed.file), PACKAGE);
	const read = (f) => readFileSync(join(dir, f), 'utf8');
	const manifest = JSON.parse(read('package.json'));
	const problems = [
		...tarballProblems(packed.files, manifest),
		...bomProblems({ files: packed.files, read, vendored: packed.vendoredPackages }),
		...(tag && tag !== `v${manifest.version}` ? [`the tag is ${tag}, the package is ${manifest.version}`] : []),
	];
	if (problems.length) return { packed, manifest, problems, published: false };
	const log = execFileSync('npm', publishArgs(packed.file, publish), { encoding: 'utf8', timeout: 600_000, stdio: ['ignore', 'pipe', 'pipe'] });
	return { packed, manifest, problems, published: publish, log };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const r = release({ publish: process.argv.includes('--publish') });
	const bom = JSON.parse(readFileSync(join(dirname(r.packed.file), PACKAGE, BOM), 'utf8'));
	console.log(`${r.packed.file}: ${r.packed.files.length} files, ${r.packed.packages} inner packages, ${r.packed.vendoredPackages.length} copied packages, ${bom.components.length} SBOM components`);
	console.log(`peers: ${Object.entries(r.manifest.peerDependencies).map(([n, v]) => `${n} ${v}`).join(', ')}`);
	for (const p of r.problems) console.log(`problem: ${p}`);
	if (r.log) console.log(r.log.trim());
	console.log(r.published ? `published ${r.manifest.name}@${r.manifest.version}` : `rehearsal: ${r.manifest.name}@${r.manifest.version} was not published`);
	process.exit(r.problems.length ? 1 : 0);
}
