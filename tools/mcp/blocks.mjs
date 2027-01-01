// The blocks of the showcase site that travel in the package: node tools/mcp/blocks.mjs <package folder>
//   docs/blocks.md            what each block does
//   docs/blocks/<block>.md    its code in each framework, and docs/blocks/<records>.ts, which several blocks import
// The code is what the registry of the site gives (apps/showcase/src/registry.ts). The frameworks of a block share a page so
// that gzip finds what they have in common: a file for each makes the package larger by another 310 kB.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BLOCK_GROUPS } from '../../apps/showcase/src/blocks.ts';
import { filesOf, FRAMEWORKS } from '../../apps/showcase/src/registry.ts';

const root = new URL('../../apps/showcase', import.meta.url).pathname;
const docs = join(process.argv[2], 'docs');
const text = ['# Blocks', 'Parts of a page that already work, to copy into an app and change. The code of each is in `docs/blocks`, in every framework.'];
mkdirSync(join(docs, 'blocks'));
for (const { title, text: about, blocks } of BLOCK_GROUPS) {
	text.push(`## ${title}`, about);
	for (const [id, block] of Object.entries(blocks)) {
		text.push(`### ${id}`, `${block.title}. ${block.text}`);
		const page = [`# ${id}`, `${block.title}. ${block.text}`];
		for (const framework of FRAMEWORKS) {
			page.push(`## ${framework}`);
			for (const [name, code] of await filesOf(framework, id, root)) {
				if (/^(plan|orders)\.ts$/.test(name)) writeFileSync(join(docs, 'blocks', name), code);
				else page.push(`${name}:`, `\`\`\`${name.split('.').at(-1)}\n${code.trim()}\n\`\`\``);
			}
		}
		writeFileSync(join(docs, 'blocks', `${id}.md`), `${page.join('\n\n')}\n`);
	}
}
writeFileSync(join(docs, 'blocks.md'), `${text.join('\n\n')}\n`);
