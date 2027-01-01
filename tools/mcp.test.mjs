// Speaks the Model Context Protocol to the server of the package over a pipe, as a client does, with the documentation
// made from this repository.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { viewExample, writeDocs } from './mcp/docs.mjs';
import { innerPackages, publicNames } from './one-package.mjs';

const root = new URL('..', import.meta.url).pathname;
let dir;
before(() => {
	dir = mkdtempSync(join(tmpdir(), 'fs-mcp-'));
	const packages = innerPackages();
	writeDocs({ out: dir, packages, root, named: (text) => publicNames(text, packages) });
	execFileSync(process.execPath, [join(root, 'tools/mcp/blocks.mjs'), dir], { timeout: 60_000, killSignal: 'SIGKILL' });
	mkdirSync(join(dir, 'bin'));
	cpSync(join(root, 'tools/mcp/server.mjs'), join(dir, 'bin/flowact.js'));
	cpSync(join(root, 'README.md'), join(dir, 'README.md'));
	writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.8.7', type: 'module' }));
});
after(() => rmSync(dir, { recursive: true, force: true }));

/** Starts the server. `send` writes a line and waits for the next reply; `end` closes the pipe and gives the exit code. */
function connect() {
	const child = spawn(process.execPath, [join(dir, 'bin/flowact.js'), 'mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
	const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
	const write = (message) => child.stdin.write(`${typeof message === 'string' ? message : JSON.stringify(message)}\n`);
	return {
		write,
		send: async (message) => (write(message), JSON.parse((await lines.next()).value)),
		end: () => new Promise((done) => (child.on('exit', done), child.stdin.end())),
	};
}
const _meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };
const request = (id, method, params = {}) => ({ jsonrpc: '2.0', id, method, params });

test('a client that opens with initialize lists the tools and calls each one', async () => {
	const { write, send, end } = connect();
	const init = await send(request(1, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } }));
	assert.equal(init.id, 1);
	assert.equal(init.result.protocolVersion, '2025-11-25');
	assert.deepEqual([init.result.serverInfo.name, init.result.serverInfo.version, init.result.capabilities], ['flowact', '9.8.7', { tools: {} }]);
	write({ jsonrpc: '2.0', method: 'notifications/initialized' });
	assert.deepEqual((await send(request(2, 'ping'))).result, {}, 'the notification got no reply');

	const { tools } = (await send(request(3, 'tools/list'))).result;
	assert.deepEqual(tools.map((tool) => tool.name), ['search_docs', 'get_props', 'get_example', 'get_block']);
	for (const tool of tools) assert.equal(tool.inputSchema.type, 'object');

	const call = async (name, args) => {
		const { result } = await send(request(4, 'tools/call', { name, arguments: args }));
		assert.equal(result.content[0].type, 'text');
		return [result.isError, result.content[0].text];
	};
	const [, found] = await call('search_docs', { query: 'critical path', limit: 3 });
	assert.match(found, /^## Critical path \(docs\/scheduling\.md:\d+\)\n/);
	assert.equal(found.match(/^## /gm).length, 3);
	const [, props] = await call('get_props', { name: 'datepicker', framework: 'vue' });
	assert.match(props, /^From flowact\/vue \(docs\/ui-vue\.md:\d+\)/);
	assert.match(props, /\| `clearable` \|/);
	assert.doesNotMatch(props, /@flowact\//);
	const [, view] = await call('get_props', { name: 'Kanban', framework: 'react' });
	assert.match(view, /renderCard: [\s\S]*interface KanbanOptions[\s\S]*interface BoardConfig/);
	const [, example] = await call('get_example', { name: 'Gantt', framework: 'angular' });
	assert.match(example, /import { Gantt } from 'flowact\/angular';[\s\S]*<fs-gantt \[store\]="options\.store"/);
	assert.match((await call('get_example', { name: 'CardTitle', framework: 'svelte' }))[1], /^Card in svelte/, 'a part is shown in the whole it belongs to');

	const [, blocks] = await call('get_block', { name: 'rules to filter a table', framework: 'vue' });
	assert.match(blocks, /^Blocks that fit [^\n]*\n\n[\s\S]*- filter-builder: Filter builder\. /);
	const [, block] = await call('get_block', { name: 'Filter builder', framework: 'angular' });
	assert.match(block, /^filter-builder in angular \(docs\/blocks\/filter-builder\.md:\d+\)[\s\S]*\nfilter-builder\.ts:\n[\s\S]*from 'flowact\/angular'[\s\S]*export class FilterBuilder[\s\S]*\norders\.ts:\n[\s\S]*export const ORDERS/);
	const [, parts] = await call('get_block', { name: 'org-chart', framework: 'svelte' });
	assert.match(parts, /org-chart\.svelte:\n[\s\S]*org-chart-member\.svelte:\n/, 'every file of it, its own first');
	assert.ok((await call('get_block', { name: 'zzz', framework: 'vue' }))[0]);

	const [failed, near] = await call('get_props', { name: 'Datepick', framework: 'react' });
	assert.ok(failed);
	assert.match(near, /Close to it: .*DatePicker/);
	for (const [args, why] of [[{}, /"name" is required/], [{ name: 'Gantt', framework: 'ember' }, /one of react, vue/], [{ name: 5, framework: 'vue' }, /of type string/], [{ name: 'Gantt', framework: 'vue', path: '/etc' }, /"path" is not an argument/]]) {
		const [isError, text] = await call('get_props', args);
		assert.ok(isError);
		assert.match(text, why);
	}
	assert.equal(await end(), 0, 'it ends when the client closes the pipe');
});

test('a client of the current revision needs no handshake, and every request says its version', async () => {
	const { send, end } = connect();
	const found = await send(request('d', 'server/discover', { _meta }));
	assert.deepEqual([found.id, found.result.resultType, found.result.supportedVersions, found.result.cacheScope], ['d', 'complete', ['2026-07-28'], 'public']);
	assert.equal(found.result._meta['io.modelcontextprotocol/serverInfo'].name, 'flowact');
	const listed = await send(request(1, 'tools/list', { _meta }));
	assert.equal(listed.result.resultType, 'complete');
	assert.ok(listed.result.ttlMs > 0);
	const called = await send(request(2, 'tools/call', { _meta, name: 'get_example', arguments: { name: 'Button', framework: 'react' } }));
	assert.deepEqual([called.result.resultType, called.result.isError], ['complete', false]);
	const old = await send(request(3, 'tools/list', { _meta: { ..._meta, 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } }));
	assert.deepEqual(old.error, { code: -32022, message: 'Unsupported protocol version', data: { supported: ['2026-07-28'], requested: '1900-01-01' } });
	assert.equal((await send(request(4, 'tools/list'))).error.code, -32602, 'no version and no handshake');
	assert.equal(await end(), 0);
});

test('a bad message gets the error of the protocol, and the next one is still answered', async () => {
	const { send, end } = connect();
	const code = async (message) => (await send(message)).error.code;
	assert.deepEqual(await send('{ not json'), { jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' } });
	assert.equal(await code('[]'), -32600);
	assert.equal(await code({ jsonrpc: '2.0', id: null, method: 'tools/list' }), -32600);
	assert.equal(await code({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: 'x' }), -32602);
	assert.equal(await code(request(2, 'resources/list', { _meta })), -32601);
	assert.equal(await code(request(3, 'tools/call', { _meta, name: 'rm' })), -32602);
	assert.equal(await code(request(4, 'tools/call', { _meta, name: 'get_props', arguments: [] })), -32602);
	assert.equal((await send(request(5, 'tools/list', { _meta }))).result.tools.length, 4);
	assert.equal(await end(), 0);
});

test('the example of a view fails to be written when its README no longer has the call it is made from', () => {
	assert.equal(globSync('docs/examples/*/*', { cwd: dir }).length, 28);
	const readme = readFileSync(join(dir, 'docs/kanban.md'), 'utf8');
	assert.throws(() => viewExample('react', 'Kanban', readme.replace('createKanban(document', 'start(document')), /does not end in createKanban/);
	assert.throws(() => viewExample('react', 'Kanban', readme.replace('  card: (el)', '  cards: (el)')), /no `card`/);
});
