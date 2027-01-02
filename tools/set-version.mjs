// Release step: writes a version everywhere the repository states it, and dates the changelog heading.
//   node tools/set-version.mjs <version> [YYYY-MM-DD]
import { globSync, readFileSync, writeFileSync } from 'node:fs';

const [version, date = new Date().toLocaleDateString('sv')] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version ?? '') || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('usage: node tools/set-version.mjs <version> [YYYY-MM-DD]');
const root = new URL('..', import.meta.url).pathname;
const old = JSON.parse(readFileSync(`${root}packages/ui/package.json`, 'utf8')).version;

/** Replaces `from` in a file and stops when it is not there, so no place is missed in silence. */
function put(file, from, to) {
	const text = readFileSync(root + file, 'utf8');
	if (!text.includes(from)) throw new Error(`${file} has no "${from}"`);
	writeFileSync(root + file, text.replace(from, to));
}

put('CHANGELOG.md', '## Unreleased\n', `## ${version} (${date})\n`);
put('README.md', `Version ${old}.`, `Version ${version}.`);
put('.github/ISSUE_TEMPLATE/bug.yml', `placeholder: ${old},`, `placeholder: ${version},`);
put('docs/accessibility-conformance.md', `Product: flowact ${old},`, `Product: flowact ${version},`);
put('docs/accessibility-conformance.md', /^- Date: .*$/m.exec(readFileSync(`${root}docs/accessibility-conformance.md`, 'utf8'))[0], `- Date: ${date}.`);
// server.json has the version twice, its own and that of the package, and `put` replaces the first it finds.
for (const file of ['server.json', 'server.json', 'skills/.claude-plugin/plugin.json']) put(file, `"version": "${old}"`, `"version": "${version}"`);
for (const file of globSync('packages/*/package.json', { cwd: root })) if (readFileSync(root + file, 'utf8').includes('"version"')) put(file, `"version": "${old}"`, `"version": "${version}"`);
console.log(`${old} is now ${version}. Take what ships out of docs/roadmap.md by hand.`);
