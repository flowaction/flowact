#!/usr/bin/env node
// `npx flowact mcp`: a Model Context Protocol server over stdin and stdout that gives a coding agent the documentation
// of the installed version. It reads the docs/ folder of this package and nothing else: no network, no writing.
// Protocol: https://modelcontextprotocol.io/specification/2026-07-28, where every request carries its version, and the
// revisions before it, where `initialize` opens the talk. Most clients still speak those.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const MODERN = '2026-07-28';
const LEGACY = ['2025-11-25', '2025-06-18'];
const META = 'io.modelcontextprotocol/';
const EXTENSIONS = { react: 'tsx', vue: 'vue', svelte: 'svelte', angular: 'ts' };
const FRAMEWORKS = Object.keys(EXTENSIONS);

/* ---------- the documentation ---------- */

const once = (make) => {
	const made = new Map();
	return (key) => made.get(key) ?? made.set(key, make(key)).get(key);
};
const read = once((file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : ''));

/** The headings of a page with the text down to the next heading of any level, and `end`, the line where the part with its own headings ends. */
const sections = once((file) => {
	const lines = read(file).split('\n');
	const found = [];
	let fenced = false;
	lines.forEach((line, at) => {
		if (line.startsWith('```')) fenced = !fenced;
		const heading = fenced ? null : /^(#{1,6}) (.+)$/.exec(line);
		if (heading) found.push({ file, line: at + 1, level: heading[1].length, title: heading[2].replace(/<[^>]*>/g, '').trim() || 'flowact' });
	});
	return found.map((one, i) => ({
		...one,
		text: lines.slice(one.line, (found[i + 1]?.line ?? lines.length + 1) - 1).join('\n').trim(),
		whole: lines.slice(one.line - 1, (found.slice(i + 1).find((next) => next.level <= one.level)?.line ?? lines.length + 1) - 1).join('\n').trim(),
	}));
});

/** The declarations of a page of docs/api. */
const declarations = once((file) => {
	const text = read(file);
	return [...text.matchAll(/^export (?:declare )?(?:abstract )?(?:function|const|class|interface|type) (\w+)[\s\S]*?(?=\n\nexport |\n```)/gm)].map((m) => ({
		file, line: text.slice(0, m.index).split('\n').length, title: m[1], text: m[0], whole: m[0],
	}));
});

const BLOCKS = 'docs/blocks.md';
const list = (folder) => readdirSync(join(root, folder)).filter((file) => file.endsWith('.md')).sort().map((file) => `${folder}/${file}`);
const pages = () => list('docs');
const apis = () => list('docs/api');
/** The framework a page is about, or undefined. */
const about = (file) => FRAMEWORKS.find((name) => [name, `ui-${name}`].includes(basename(file, '.md')));

const fold = (text) => text.normalize('NFKD').toLowerCase();
/** The words of a text, without the `s` of a plural. `DatePicker` is also `date` and `picker`. */
const words = (text) => (fold(text.replace(/([a-z\d])([A-Z])/g, '$1 $2')).match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => word.replace(/(?<=\w{3})s$/, ''));
const PLAIN = new Set('a an and are can do does for from how i in is it my of on or that the to use what when with'.split(' '));

const index = once(() => [...['README.md', ...pages()].flatMap(sections), ...apis().flatMap(declarations)].map((one) => {
	const count = new Map();
	for (const word of words(one.text)) count.set(word, (count.get(word) ?? 0) + 1);
	return { ...one, head: new Set([...words(one.title), fold(one.title)]), place: new Set(words(basename(one.file, '.md'))), count };
}));

/** The sections that fit a query best, of all pages or of one. A word that few sections have counts for more, and one in a heading for most. */
function search(query, framework, limit, page) {
	const all = index('all').filter((one) => (page ? one.file === page : !about(one.file) || about(one.file) === (framework ?? 'react')));
	const terms = [...new Set([...words(query), ...query.split(/\s+/).map(fold)])].filter(Boolean);
	const asked = terms.filter((word) => !PLAIN.has(word));
	const weights = asked.map((word) => {
		const having = all.filter((one) => one.count.has(word) || one.head.has(word)).length;
		return having ? Math.log(1 + all.length / having) : 0;
	});
	return all
		.map((one) => {
			let [score, met] = [0, 0];
			asked.forEach((word, i) => {
				const n = one.count.get(word) ?? 0;
				const fit = (one.head.has(word) ? 3 : 0) + (one.place.has(word) ? 1 : 0) + n / (n + 2);
				score += weights[i] * fit;
				if (fit) met += weights[i];
			});
			// A section with every word comes before one that repeats a single word.
			return { one, score: (score * met) / (one.file.startsWith('docs/api/') || one.file === BLOCKS ? 2 : 1) };
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score || a.one.file.localeCompare(b.one.file) || a.one.line - b.one.line)
		.slice(0, limit)
		.map(({ one }) => one);
}

/* ---------- the tools ---------- */

const same = (name) => (one) => one.title.toLowerCase() === name.toLowerCase();
const kitOf = (framework) => {
	const parts = sections(`docs/ui-${framework}.md`);
	return parts.slice(parts.findIndex((one) => one.title === 'Button'));
};
const viewsOf = (framework) => declarations(`docs/api/${framework}.md`).filter((one) => /^export declare/.test(one.text));
const cut = (text, most) => (text.length > most ? `${text.slice(0, most)}\n...` : text);
const fence = (language, code) => `\`\`\`${language}\n${code.trim()}\n\`\`\``;
const at = ({ file, line }) => `${file}:${line}`;

/** An answer the agent can act on, where the call itself was right. */
class Refusal extends Error {}
function unknown(name, framework) {
	const names = [...new Set([...viewsOf(framework), ...kitOf(framework)].map((one) => one.title))];
	const near = names.filter((one) => words(one).some((word) => word.length > 2 && fold(name).includes(word)) || fold(one).includes(fold(name)));
	return new Refusal(`flowact ${version} has no "${name}" for ${framework}. ${near.length ? `Close to it: ${near.slice(0, 10).join(', ')}.` : 'search_docs finds a component by what it does.'}`);
}

/** The options a view takes in every framework with what they extend, and the notes on them in the README of its package. */
function optionsOf(view) {
	const file = apis().filter((one) => !about(one)).find((one) => declarations(one).some(same(`${view}Options`)));
	if (!file) return [];
	const found = [declarations(file).find(same(`${view}Options`))];
	for (const one of found) {
		const [head] = one.text.split(/ \{$/m);
		found.push(...declarations(file).filter((other) => !found.includes(other) && head.slice(head.indexOf(one.title) + one.title.length).match(/\w+/g)?.includes(other.title)));
	}
	const notes = sections(`docs/${basename(file)}`).find((one) => /^API\b/.test(one.title));
	const listed = /```ts\n([\s\S]*?)```/.exec(notes?.text ?? '')?.[1];
	return [
		...found.map((one) => `The options (${at(one)}):\n\n${fence('ts', one.text)}`),
		...(listed?.includes(`create${view}(`) ? [`What they mean (${at(notes)}). The names stand for your own:\n\n${fence('ts', listed)}`] : []),
	];
}

function getProps({ name, framework }) {
	const part = kitOf(framework).find(same(name));
	if (part) {
		// The example is get_example's.
		const text = part.level === 2 ? part.whole.replace(new RegExp(`\n\`\`\`${EXTENSIONS[framework]}\n(?=[\\s\\S]*?from 'flowact/)[\\s\\S]*?\`\`\`\n`), '') : part.whole;
		return `From flowact/${framework} (${at(part)})\n\n${text}`;
	}
	const view = viewsOf(framework).find(same(name));
	if (!view) throw unknown(name, framework);
	const props = declarations(`docs/api/${framework}.md`).filter((one) => one.title === `${view.title}Props`);
	// Vue writes the props a second time after the events.
	const own = [view, ...props].map((one) => one.text.split(/^\}, string, /m)[0]);
	return [`${view.title} from flowact/${framework} (${at(view)})`, ...own.map((text) => fence('ts', text)), ...optionsOf(view.title), `How ${framework} passes them: "API" in docs/${framework}.md.`].join('\n\n');
}

function getExample({ name, framework }) {
	const parts = kitOf(framework);
	const found = parts.findIndex(same(name));
	if (found >= 0) {
		// A part such as CardTitle is shown where it is used, in the example of the Card.
		const whole = parts.slice(0, found + 1).findLast((one) => one.level === 2);
		const code = new RegExp(`\`\`\`${EXTENSIONS[framework]}\n([\\s\\S]*?)\`\`\``).exec(whole.whole)?.[1];
		if (code) return `${whole.title} in ${framework} (${at(whole)})\n\n${fence(EXTENSIONS[framework], code)}`;
	}
	const view = viewsOf(framework).find(same(name));
	if (!view) throw unknown(name, framework);
	const file = `docs/examples/${framework}/${view.title}.${EXTENSIONS[framework]}`;
	if (read(file)) return `${view.title} in ${framework} (${file})\n\n${fence(EXTENSIONS[framework], read(file))}`;
	const uses = [...read(`docs/${framework}.md`).matchAll(/```\w+\n([\s\S]*?)```/g)].flatMap(([, code]) => code.split('\n')).filter((line) => new RegExp(`(<|h\\()${view.title}\\b|<fs-${view.title.replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase()}\\b`).test(line));
	return `${view.title} has no example file of its own. In docs/${framework}.md it is used like this, with names that stand for your own:\n\n${fence(EXTENSIONS[framework], uses.join('\n') || `import { ${view.title} } from 'flowact/${framework}';`)}\n\nget_props lists what it takes.`;
}

function getBlock({ name, framework }) {
	const blocks = sections(BLOCKS).filter((one) => one.level === 3);
	const asked = fold(name.trim());
	const block = blocks.find((one) => one.title === asked || fold(one.text).startsWith(`${asked}. `));
	if (!block) {
		const near = search(name, framework, 10, BLOCKS).filter((one) => one.level === 3);
		if (!near.length) throw new Refusal(`flowact ${version} has no block for "${name}". Try other words for what it does, or read the list in ${BLOCKS}.`);
		return `Blocks that fit "${name}", the best first. Ask again with one of these names to get its code.\n\n${near.map((one) => `- ${one.title}: ${one.text}`).join('\n')}`;
	}
	const code = sections(`docs/blocks/${block.title}.md`).find(same(framework));
	const records = ['orders', 'plan'].filter((one) => code.text.includes(`from './${one}'`));
	return [
		`${block.title} in ${framework} (${at(code)}): ${block.text}`,
		code.text,
		...records.map((one) => `${one}.ts:\n\n${fence('ts', read(`docs/blocks/${one}.ts`))}`),
		'Put each file under its name into one folder of the app. The records are samples: put those of the app in their place.',
	].join('\n\n');
}

function searchDocs({ query, framework, limit = 5 }) {
	const found = search(query, framework, limit);
	if (!found.length) throw new Refusal(`Nothing in the documentation of flowact ${version} has "${query}". Try other words, or the name of a component.`);
	return [...found.map((one) => `## ${one.title} (${at(one)})\n\n${cut(one.text, 1500) || 'See the headings under it.'}`), `The files are in ${root}. Read on there from the line given.`].join('\n\n');
}

const name = { type: 'string', minLength: 1, maxLength: 100, description: 'The component or view, such as DatePicker or Gantt' };
const framework = { type: 'string', enum: FRAMEWORKS, description: 'The framework of the app' };
const annotations = { readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false };
const TOOLS = [
	{
		name: 'search_docs',
		title: 'Search the flowact documentation',
		description: 'Finds sections of the documentation of the installed flowact version: views (Gantt, Grid, Scheduler, Kanban, TimelineView, Plot, Graph), basic components, data, scheduling, themes, and file formats. Gives the text and the file and line it stands at.',
		inputSchema: {
			type: 'object',
			properties: {
				query: { type: 'string', minLength: 1, maxLength: 200, description: 'Words to look for, in English' },
				framework: { ...framework, description: 'Leaves out what is about the other frameworks. React when left out' },
				limit: { type: 'integer', minimum: 1, maximum: 20, description: 'How many sections. 5 when left out' },
			},
			required: ['query'],
			additionalProperties: false,
		},
		annotations,
		run: searchDocs,
	},
	{
		name: 'get_props',
		title: 'Props of a flowact component',
		description: 'The props, events, and types of one component or view in one framework, from the installed version.',
		inputSchema: { type: 'object', properties: { name, framework }, required: ['name', 'framework'], additionalProperties: false },
		annotations,
		run: getProps,
	},
	{
		name: 'get_example',
		title: 'Example of a flowact component',
		description: 'A complete example of one component or view in one framework, with its imports. Each was compiled against this version.',
		inputSchema: { type: 'object', properties: { name, framework }, required: ['name', 'framework'], additionalProperties: false },
		annotations,
		run: getExample,
	},
	{
		name: 'get_block',
		title: 'Code of a flowact block',
		description: 'The code of a block, a part of a page that already works, in one framework: tables with filters, forms, sign-in, settings, dashboards, plans, chat. Takes its name, or words for what it does, and then answers with the blocks that fit.',
		inputSchema: { type: 'object', properties: { name: { ...name, description: 'The name of the block, such as filter-builder, or what it does, such as approve a request' }, framework }, required: ['name', 'framework'], additionalProperties: false },
		annotations,
		run: getBlock,
	},
];

/** What is wrong with the arguments of a tool, as a sentence, or undefined. Knows the keywords the schemas above use. */
function wrong(args, { properties, required }) {
	for (const key of required) if (args[key] === undefined) return `"${key}" is required`;
	for (const [key, value] of Object.entries(args)) {
		if (!Object.hasOwn(properties, key)) return `"${key}" is not an argument. There are: ${Object.keys(properties).join(', ')}`;
		const rule = properties[key];
		if (rule.type === 'integer' ? !Number.isInteger(value) : typeof value !== rule.type) return `"${key}" must be of type ${rule.type}`;
		if (rule.enum && !rule.enum.includes(value)) return `"${key}" must be one of ${rule.enum.join(', ')}`;
		if (rule.type === 'string' && (value.trim().length < rule.minLength || value.length > rule.maxLength)) return `"${key}" must have ${rule.minLength} to ${rule.maxLength} characters`;
		if (rule.type === 'integer' && (value < rule.minimum || value > rule.maximum)) return `"${key}" must be from ${rule.minimum} to ${rule.maximum}`;
	}
}

/* ---------- the protocol ---------- */

class RpcError extends Error {
	constructor(code, message, data) {
		super(message);
		Object.assign(this, { code, data });
	}
}
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const serverInfo = { name: 'flowact', title: 'flowact documentation', version };
const instructions = `Documentation of flowact ${version}, the version installed here. Before you write code with a component, get its props and its example in the framework of the app. Before you build a part of a page, look for a block that does it. Import from flowact/<framework>.`;

function callTool(params) {
	if (typeof params.name !== 'string') throw new RpcError(-32602, 'params.name must be a string');
	if (params.arguments !== undefined && !isObject(params.arguments)) throw new RpcError(-32602, 'params.arguments must be an object');
	const tool = TOOLS.find((one) => one.name === params.name);
	if (!tool) throw new RpcError(-32602, `Unknown tool: ${params.name.slice(0, 100)}`);
	const args = params.arguments ?? {};
	const answer = (text, isError) => ({ content: [{ type: 'text', text }], isError });
	const problem = wrong(args, tool.inputSchema);
	if (problem) return answer(`Wrong arguments: ${problem}.`, true);
	try {
		return answer(tool.run(args), false);
	} catch (error) {
		if (error instanceof Refusal) return answer(error.message, true);
		throw error;
	}
}

/** Whether an `initialize` came. It chooses the older revisions for the requests that carry no version of their own. */
let opened = false;

function answer(method, params) {
	const meta = isObject(params._meta) ? params._meta : {};
	const asked = meta[`${META}protocolVersion`];
	const modern = asked !== undefined;
	if (!modern && method === 'initialize') {
		if (typeof params.protocolVersion !== 'string') throw new RpcError(-32602, 'params.protocolVersion must be a string');
		opened = true;
		return { protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], capabilities: { tools: {} }, serverInfo, instructions };
	}
	if (modern) {
		if (asked !== MODERN) throw new RpcError(-32022, 'Unsupported protocol version', { supported: [MODERN], requested: asked });
		if (!isObject(meta[`${META}clientCapabilities`])) throw new RpcError(-32602, `params._meta["${META}clientCapabilities"] is required`);
	} else if (!opened) throw new RpcError(-32602, `params._meta["${META}protocolVersion"] is required. Supported: ${MODERN}, and ${LEGACY.join(' and ')} after initialize`);
	const done = (result) => (modern ? { resultType: 'complete', ...result, _meta: { [`${META}serverInfo`]: serverInfo } } : result);
	// The lists change with the installed version only, and with it this process.
	const kept = modern ? { ttlMs: 3_600_000, cacheScope: 'public' } : {};
	if (method === 'server/discover' && modern) return done({ supportedVersions: [MODERN], capabilities: { tools: {} }, instructions, ...kept });
	if (method === 'ping' && !modern) return {};
	if (method === 'tools/list') return done({ tools: TOOLS.map(({ run, ...tool }) => tool), ...kept });
	if (method === 'tools/call') return done(callTool(params));
	throw new RpcError(-32601, `Method not found: ${method.slice(0, 100)}`);
}

/** The reply to one line, or undefined for a message that gets none. */
function reply(line) {
	let message;
	try {
		message = JSON.parse(line);
	} catch {
		return { error: { code: -32700, message: 'Parse error' } };
	}
	const id = isObject(message) && (typeof message.id === 'string' || Number.isInteger(message.id)) ? { id: message.id } : {};
	try {
		if (!isObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') throw new RpcError(-32600, 'Invalid Request');
		if (message.id === undefined) return undefined;
		if (id.id === undefined) throw new RpcError(-32600, 'Invalid Request: id must be a string or an integer');
		if (message.params !== undefined && !isObject(message.params)) throw new RpcError(-32602, 'params must be an object');
		return { ...id, result: answer(message.method, message.params ?? {}) };
	} catch (error) {
		if (error instanceof RpcError) return { ...id, error: { code: error.code, message: error.message, ...(error.data && { data: error.data }) } };
		console.error(error);
		return { ...id, error: { code: -32603, message: 'Internal error' } };
	}
}

if (process.argv[2] !== 'mcp' || process.argv.length > 3) {
	console.error(`flowact ${version}\n\nUsage: flowact mcp   serves the documentation of this version to a coding agent (MCP over stdio)`);
	process.exit(process.argv[2] === '--help' ? 0 : 1);
}
// A client that is gone reads no more.
process.stdout.on('error', () => process.exit(0));
createInterface({ input: process.stdin }).on('line', (line) => {
	if (!line.trim()) return;
	const message = reply(line);
	if (message) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
});
