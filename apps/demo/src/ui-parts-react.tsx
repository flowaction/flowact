/** UI kit display parts, React. */
import * as kit from '@flowact/ui-react';
import { createElement, type ElementType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { mountPage } from './ui-basics-setup.ts';
import { type Node, TREE } from './ui-parts-tree.ts';

const draw = (node: Node): ReactNode => (typeof node === 'string' ? node : createElement((kit as unknown as Record<string, ElementType>)[node[0]] as ElementType, node[1] ?? {}, ...node.slice(2).map((child) => draw(child as Node))));
const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(createElement('main', { className: 'ui-basics' }, ...TREE.map(draw), <kit.Badge key="badge" as="a" href="#badge" tone="info">A badge that is a link</kit.Badge>));
mountPage({ unmount: () => root.unmount() });
