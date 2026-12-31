import { readFileSync } from 'node:fs';
import { PRODUCT } from './name.ts';
import { SAID, SETS, type SetId } from './sets.ts';

export interface Part { readonly name: string; readonly text: string; readonly set: SetId }
export interface Prop { readonly name: string; readonly type: string; readonly first: string; readonly text: string }
const FRAMEWORKS = [['React', 'ui-react'], ['Vue', 'ui-vue'], ['Svelte', 'ui-svelte'], ['Angular', 'ui-angular']] as const;

/** The section of each component in the public README of a package. Read when the site is built. */
function sectionsOf(pack: string): Map<string, string> {
  const text = readFileSync(`${process.cwd()}/../../packages/${pack}/README.md`, 'utf8');
  return new Map(text.split(/^## /m).slice(1).map((section) => [section.slice(0, section.indexOf('\n')), section.slice(section.indexOf('\n'))]));
}
const plain = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`/g, '');

/** The set of each component, from the list at the head of the README. */
function setsOf(): Map<string, SetId> {
  const text = readFileSync(`${process.cwd()}/../../packages/ui-react/README.md`, 'utf8');
  return new Map([...text.matchAll(/^- ([A-Z][a-z ]+): (\[\w+\]\(#.*)$/gm)].flatMap(([, title, list]) => {
    const set = SETS.find(({ from }) => (from as readonly string[]).includes(title!));
    return [...list!.matchAll(/\[(\w+)\]/g)].flatMap(([, name]): [string, SetId][] => (set ? [[name!, /Date|Time|Month|Calendar/.test(name!) && set.id === 'fields' ? 'dates' : set.id]] : []));
  }));
}

/** Every component the React package documents, with the first sentence about it. */
export function partsOf(): Part[] {
  const sets = setsOf();
  return [...sectionsOf('ui-react')].flatMap(([name, section]): Part[] => {
    if (!/^[A-Z][A-Za-z]+$/.test(name) || !section.includes('```tsx')) return [];
    const first = section.slice(0, section.indexOf('```')).split('\n').find((line) => /^[A-Z]/.test(line)) ?? '';
    const set = sets.get(name);
    if (!set) throw new Error(`${name} is in no set. Give its group in the README a set in sets.ts`);
    return [{ name, text: SAID[name] ?? plain(first).split(/(?<=\.)\s/)[0]!, set }];
  });
}

/** One component: what is said about it, its example in every framework, and the props of each of its pieces in React. */
export function partOf(name: string) {
  const section = sectionsOf('ui-react').get(name)!;
  // A component of several pieces has a table for each, under a heading with its name.
  const tables = section.split(/^### /m).map((piece, i) => ({
    name: i ? piece.slice(0, piece.indexOf('\n')) : name,
    props: piece.split('\n').filter((line) => /^\| `/.test(line)).map((line): Prop => {
      const [, prop = '', type = '', first = '', text = ''] = line.split(/(?<!\\)\|/).map((cell) => plain(cell.trim().replaceAll('\\|', '|')));
      return { name: prop, type, first, text };
    }),
  })).filter(({ props }) => props.length > 0);
  return {
    text: plain(section.slice(0, section.indexOf('```')).trim()).split(/\n\s*\n/).filter(Boolean),
    tables,
    code: Object.fromEntries(FRAMEWORKS.flatMap(([framework, pack]) => {
      const code = /```\w+\n([\s\S]*?)```/.exec(sectionsOf(pack).get(name) ?? '')?.[1];
      return code ? [[framework, code]] : [];
    })),
  };
}
