// The documentation that travels in the package, in docs/. The MCP server (server.mjs) reads it, and so can a person.
//   docs/<package>.md                  the README of each part, with the names an app imports
//   docs/api/<package>.md              the declarations of each part. The basic UI has its props in its README
//   docs/examples/<framework>/<View>   the README's first example of a view, written for each framework
// Nothing here is written by hand, so it says what this version of the package does.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Each view: its package, the type of its options, a type that needs, and the option a framework fills with content of its own. */
const VIEWS = {
	Gantt: { slot: 'gantt', options: 'GanttOptions<{ id: number; name: string; start: Minute; end: Minute }>', type: 'Minute' },
	Grid: { slot: 'grid', options: 'GridOptions<{ id: number; name: string; stock: number }>' },
	Scheduler: { slot: 'scheduler', options: 'SchedulerOptions<Meeting>' },
	Kanban: { slot: 'kanban', options: 'KanbanOptions<{ id: number; title: string; status: string; order: string }>', content: 'card' },
	TimelineView: { slot: 'timeline-view', options: 'TimelineViewOptions<Job, { id: string; name: string }>' },
	Plot: { slot: 'chart', options: 'PlotOptions<{ month: string; orders: number }>' },
	Graph: { slot: 'graph', options: 'GraphOptions<Step>', content: 'node' },
};
export const EXTENSIONS = { react: 'tsx', vue: 'vue', svelte: 'svelte', angular: 'ts' };

const capital = (word) => word[0].toUpperCase() + word.slice(1);
const indent = (text, by) => text.replace(/^(?=.)/gm, by);

/** The framework file that draws a view with the options of the README's first example. */
export function viewExample(framework, view, readme) {
	const { options, content, type } = VIEWS[view];
	const code = /\n## First example\n[\s\S]*?\n```ts\n([\s\S]*?)```/.exec(readme)?.[1];
	const call = new RegExp(`^create${view}\\(document\\.querySelector<HTMLElement>\\('#app'\\)!, (\\{\\n[\\s\\S]*\\n\\})\\);\\n$`, 'm').exec(code ?? '');
	if (!call) throw new Error(`${view}: the first example of its README does not end in create${view}(..., { ... })`);
	let body = call[1];
	let value;
	if (content) {
		const line = new RegExp(`^  ${content}: .*textContent = (\\w+)(\\.\\w+)\\).*\\n`, 'm').exec(body);
		if (!line) throw new Error(`${view}: no \`${content}\` that writes one text in the first example`);
		body = body.replace(line[0], '');
		value = line[2];
	}
	const kept = [...body.matchAll(/^ {2}(\w+)[:,]/gm)].map((m) => m[1]);
	const setup = code.slice(0, call.index).replace(`create${view}`, `type ${options.split('<')[0]}`).replace(/import { (?=minuteFromCivil)/, type ? `$&type ${type}, ` : '$&');
	const split = setup.lastIndexOf("';\n") + 3;
	const [imports, rest] = [setup.slice(0, split), setup.slice(split).trim()];
	const constant = `const options = ${body} satisfies ${content ? `Omit<${options}, '${content}'>` : options};\n`;
	const script = (own) => `${own}${imports}\n${rest ? `${rest}\n\n` : ''}${constant}`;
	const from = `import { ${view} } from 'flowact/${framework}';\n`;
	if (framework === 'react') {
		const draw = content ? ` render${capital(content)}={(record) => record${value}}` : '';
		return `${script(from)}\nexport const Example = () => (\n  <div style={{ height: 360 }}>\n    <${view} {...options}${draw} />\n  </div>\n);\n`;
	}
	if (framework === 'vue') {
		const inside = content ? `>\n      <template #${content}="{ record }">{{ record${value} }}</template>\n    </${view}>` : ' />';
		return `<script setup lang="ts">\n${script(from)}</script>\n\n<template>\n  <div style="height: 360px">\n    <${view} v-bind="options"${inside}\n  </div>\n</template>\n`;
	}
	if (framework === 'svelte') {
		const inside = content ? `>\n    {#snippet ${content}({ record })}{record${value}}{/snippet}\n  </${view}>` : ' />';
		return `<script lang="ts">\n${indent(script(from), '  ')}</script>\n\n<div style="height: 360px">\n  <${view} {...options}${inside}\n</div>\n`;
	}
	const tag = `fs${view.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
	const directive = content && `${view}${capital(content)}`;
	const inside = content ? `>\n        <ng-template fs${directive} let-record>{{ record${value} }}</ng-template>\n      </${tag}>` : ` />`;
	const names = content ? `${view}, ${directive}` : view;
	return `${script(`import { Component } from '@angular/core';\nimport { ${names} } from 'flowact/angular';\n`)}
@Component({
  selector: 'app-example',
  imports: [${names}],
  template: \`
    <div style="height: 360px">
      <${tag} ${kept.map((key) => `[${key}]="options.${key}"`).join(' ')}${inside}
    </div>
  \`,
})
export class Example {
  protected readonly options = options;
}
`;
}

/** Writes docs/ into the assembled package. `named` puts the names an app imports into a text. */
export function writeDocs({ out, packages, root, named }) {
	const docs = join(out, 'docs');
	mkdirSync(join(docs, 'api'), { recursive: true });
	const readme = (slot) => named(readFileSync(join(root, `packages/${slot}/README.md`), 'utf8'));
	for (const { slot, dir } of packages) {
		writeFileSync(join(docs, `${slot}.md`), named(readFileSync(join(dir, 'README.md'), 'utf8')));
		if (!slot.startsWith('ui')) writeFileSync(join(docs, 'api', `${slot}.md`), named(readFileSync(join(root, `api/${slot}.api.md`), 'utf8')));
	}
	for (const [framework, extension] of Object.entries(EXTENSIONS)) {
		mkdirSync(join(docs, 'examples', framework), { recursive: true });
		for (const [view, { slot }] of Object.entries(VIEWS)) writeFileSync(join(docs, 'examples', framework, `${view}.${extension}`), viewExample(framework, view, readme(slot)));
	}
}
