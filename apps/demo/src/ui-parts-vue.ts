/** UI kit display parts, Vue. */
import * as kit from '@flowact/ui-vue';
import { type Component, createApp, h, type VNode } from 'vue';
import { mountPage } from './ui-basics-setup.ts';
import { type Node, TREE } from './ui-parts-tree.ts';

const draw = (node: Node): VNode | string => (typeof node === 'string' ? node : h((kit as unknown as Record<string, Component>)[node[0]] as Component, node[1] ?? {}, () => node.slice(2).map((child) => draw(child as Node))));
const app = createApp({ render: () => h('main', { class: 'ui-basics' }, [...TREE.map(draw), h(kit.Badge, { as: 'a', href: '#badge', tone: 'info' }, () => 'A badge that is a link')]) });
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
