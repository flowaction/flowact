// The agent skills in skills/, the Claude Code plugin around them, and server.json. A skill names components, files,
// tools, and blocks of the package, and an agent believes it, so each name is looked up in what the package is built from.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { writeDocs } from './mcp/docs.mjs';
import { innerPackages, oneVersion, PACKAGE, publicNames } from './one-package.mjs';

const root = new URL('..', import.meta.url).pathname;
const demo = join(root, 'apps/demo');
const readJson = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const packages = innerPackages();
const SKILLS = readdirSync(join(root, 'skills'), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
const skill = (name) => readFileSync(join(root, 'skills', name, 'SKILL.md'), 'utf8');

/** What is wrong with the head of a skill, by https://agentskills.io/specification. */
function headProblems(folder, text) {
	const head = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
	if (!head) return ['no frontmatter'];
	const fields = Object.fromEntries(head.split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]));
	const { name = '', description = '' } = fields;
	return [
		...(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) && name.length <= 64 ? [] : [`bad name "${name}"`]),
		...(name === folder ? [] : [`the name "${name}" is not the folder "${folder}"`]),
		...(description && description.length <= 1024 ? [] : ['the description must have 1 to 1024 characters']),
		...(/\bUse (when|before)\b/.test(description) && /\bflowact\b/.test(description) ? [] : ['the description does not say when to use it, or for what package']),
		// Plain YAML text ends at either of these.
		...(/: | #|^["'[{>|*&!%@`]/.test(description) ? ['the description needs quotes in YAML'] : []),
	];
}

/** Whether an app can import `flowact/...`. */
function importable(path) {
	const [slot, ...rest] = path.split('/').slice(1);
	if (path === `${PACKAGE}/ui.css`) return true;
	if (packages.some((p) => p.framework === slot)) return rest.length === 0;
	const own = packages.find((p) => !p.framework && p.slot === slot);
	const sub = rest.length ? `./${rest.join('/')}` : '.';
	const star = `${dirname(sub)}/*`;
	return Boolean(own && (own.exports[sub] || (own.exports[star] && existsSync(join(own.dir, 'src', `${rest.join('/')}.ts`)))));
}

/** Names of Vue and of the settings of Angular, which the documentation of this package does not have. */
const ELSEWHERE = new Set(['reactive', 'budgets']);

/** What a skill names in its text, outside the code blocks, that the package does not have. */
function nameProblems(text, { docs, tools, blocks, words }) {
	const out = [];
	for (const [, span] of text.replace(/^```[\s\S]*?^```$/gm, '').matchAll(/`([^`\n]+)`/g)) {
		const path = span.replace(`node_modules/${PACKAGE}/`, '');
		if (/^(search|get)_\w+$/.test(span)) { if (!tools.includes(span)) out.push(`no MCP tool ${span}`); }
		else if (/^docs(\/|$)/.test(path)) { if (!existsSync(join(docs, '..', path))) out.push(`no file ${path} in the package`); }
		else if (span.startsWith('flowact-')) { if (!SKILLS.includes(span)) out.push(`no skill ${span}`); }
		else if (/^flowact\/\w/.test(span)) { if (!importable(span)) out.push(`nothing to import at ${span}`); }
		else if (/^(?!aria-)[a-z]+(-[a-z0-9]+)+$/.test(span)) { if (!blocks.includes(span)) out.push(`no block ${span}`); }
		// A component, a function, a prop, or a method: some page of the documentation has it.
		else for (const word of /^[A-Za-z][\w.]*(\(\))?$/.test(span) ? span.match(/\w+/g) : []) if (!words.has(word) && !ELSEWHERE.has(word)) out.push(`the documentation has no ${word}`);
	}
	return out;
}

let dir, facts;
before(() => {
	dir = mkdtempSync(join(tmpdir(), 'fs-skills-'));
	writeDocs({ out: dir, packages, root, named: (text) => publicNames(text, packages) });
	execFileSync(process.execPath, [join(root, 'tools/mcp/blocks.mjs'), dir], { timeout: 60_000, killSignal: 'SIGKILL' });
	mkdirSync(join(dir, 'bin'));
	cpSync(join(root, 'tools/mcp/server.mjs'), join(dir, 'bin/flowact.js'));
	writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '0.0.0', type: 'module' }));
	const ask = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } };
	const answer = execFileSync(process.execPath, [join(dir, 'bin/flowact.js'), 'mcp'], { input: `${JSON.stringify(ask)}\n`, encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' });
	const docs = join(dir, 'docs');
	const pages = ['', 'api'].flatMap((folder) => readdirSync(join(docs, folder)).filter((f) => f.endsWith('.md')).map((f) => readFileSync(join(docs, folder, f), 'utf8')));
	facts = {
		docs,
		tools: JSON.parse(answer).result.tools.map((tool) => tool.name),
		blocks: [...readFileSync(join(docs, 'blocks.md'), 'utf8').matchAll(/^### (\S+)$/gm)].map((m) => m[1]),
		words: new Set(pages.join('\n').match(/\w+/g)),
	};
});
after(() => rmSync(dir, { recursive: true, force: true }));

test('every skill has a name and a description an agent can load it by', () => {
	assert.ok(SKILLS.length >= 4);
	for (const name of SKILLS) assert.deepEqual(headProblems(name, skill(name)), [], name);
	const head = (name, description) => headProblems('a-b', `---\nname: ${name}\ndescription: ${description}\n---\n`);
	assert.deepEqual(head('a-b', 'Does flowact things. Use when needed.'), []);
	assert.match(head('A--b', 'Does flowact things. Use when needed.')[0], /bad name/);
	assert.match(head('a-c', 'Does flowact things. Use when needed.')[0], /is not the folder/);
	assert.match(head('a-b', '')[0], /1 to 1024/);
	assert.match(head('a-b', `flowact. Use when ${'x'.repeat(1024)}`)[0], /1 to 1024/);
	assert.match(head('a-b', 'Helps with flowact.')[0], /when to use it/);
	assert.match(head('a-b', 'For flowact: this. Use when needed.')[0], /quotes/);
});

test('every file, tool, block, import, and name a skill tells an agent to use is there', () => {
	for (const name of SKILLS) assert.deepEqual(nameProblems(skill(name), facts), [], name);
	const gone = '`get_story` `docs/nothing.md` `no-such-block` `flowact/nothing` `flowact/theme/presets/nothing` `flowact-nothing` `NoSuchPart`';
	assert.equal(nameProblems(gone, facts).length, 7);
	assert.deepEqual(nameProblems('`get_block` `node_modules/flowact/docs` `filter-builder` `flowact/theme/presets/ocean` `Grid`', facts), []);
});

/** The checks of apps/demo, which has the packages and the compilers of the four frameworks. */
const CHECK = {
	ts: ['pnpm', 'exec', 'tsc', '-p'],
	react: ['pnpm', 'exec', 'tsc', '-p'],
	vue: ['pnpm', 'exec', 'vue-tsc', '--noEmit', '-p'],
	svelte: ['pnpm', 'exec', 'svelte-check', '--threshold', 'error', '--tsconfig'],
	angular: [process.execPath, 'test/ng-check.mjs'],
};
const KIND = { tsx: 'react', vue: 'vue', svelte: 'svelte' };

test('the code of the skills compiles against the packages, templates included', { timeout: 600_000 }, () => {
	const out = mkdtempSync(join(demo, '.skills-'));
	try {
		const kinds = new Map();
		for (const name of SKILLS) {
			const files = [...skill(name).matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)].map(([, language, code], i) => {
				assert.ok(language === 'ts' || KIND[language], `${name}: nothing checks a block of ${language}`);
				// A first line such as `// plan.ts` names a file the blocks after it import.
				const named = /^\/\/ ([\w-]+\.ts)\n/.exec(code)?.[1];
				return { file: named ?? `block-${i}.${language}`, code, shared: Boolean(named), kind: KIND[language] ?? (code.includes("'@angular/core'") ? 'angular' : 'ts') };
			});
			for (const kind of new Set(files.map((f) => f.kind))) {
				const folder = join(out, kind, name);
				mkdirSync(folder, { recursive: true });
				kinds.set(kind, [...(kinds.get(kind) ?? []), folder]);
				for (const f of files.filter((one) => one.shared || one.kind === kind)) {
					// The names of the one package, as the packages of the workspace. A framework has two, which its barrel joins.
					const code = f.code.replace(/(from ')flowact\/(react|vue|svelte|angular)'/g, "$1./flowact-$2'").replaceAll("from 'flowact/", "from '@flowact/");
					writeFileSync(join(folder, f.file), code);
				}
				if (kind !== 'ts') writeFileSync(join(folder, `flowact-${kind}.ts`), `export * from '@flowact/${kind}';\nexport * from '@flowact/ui-${kind}';\n`);
			}
		}
		assert.deepEqual([...kinds.keys()].sort(), Object.keys(CHECK).sort(), 'each framework has code');
		for (const [kind, folders] of kinds) {
			const config = join(out, `tsconfig.${kind}.json`);
			writeFileSync(config, JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { exactOptionalPropertyTypes: false }, angularCompilerOptions: { strictTemplates: true }, include: [kind], exclude: [] }));
			const [command, ...args] = CHECK[kind];
			for (const rest of kind === 'angular' ? folders.map((folder) => [folder, config]) : [[config]]) {
				try {
					execFileSync(command, [...args, ...rest], { cwd: demo, encoding: 'utf8', timeout: 180_000, killSignal: 'SIGKILL', stdio: 'pipe' });
				} catch (error) {
					assert.fail(`${kind}: ${error.stdout}${error.stderr}`);
				}
			}
		}
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
});

test('the plugin and server.json have the version and the names of the package', () => {
	const version = oneVersion(packages);
	const server = readJson('server.json');
	assert.deepEqual([server.version, ...server.packages.map((p) => p.version)], [version, version]);
	// https://modelcontextprotocol.io/registry: GitHub sign-in gives the names under io.github.<owner>/, and a description has 100 characters at most.
	assert.equal(server.name, 'io.github.flowaction/flowact');
	assert.equal(server.packages[0].identifier, PACKAGE);
	assert.ok(server.description.length <= 100);
	const { name, plugins: [entry] } = readJson('.claude-plugin/marketplace.json');
	const plugin = readJson(join(entry.source, '.claude-plugin/plugin.json'));
	assert.deepEqual([name, entry.name, plugin.name, plugin.version], [PACKAGE, PACKAGE, PACKAGE, version]);
	assert.equal(basename(entry.source), 'skills', 'the plugin is the folder of the skills, so there is no second copy');
	assert.ok(!existsSync(join(root, '.mcp.json')), 'a server at the root would start for everyone who works on this repository');
});
