import { readFileSync } from 'node:fs';
import { Toaster } from '@flowact/ui-react';
import Link from 'next/link';
import { codeOfBlocks } from '../../../../../block-files.ts';
import { type Block, BLOCK_GROUPS, BLOCKS } from '../../../../../blocks.ts';
import { partsOf } from '../../../../../index-of-parts.ts';
import { KINDS } from '../../../../../kinds.ts';
import { BlockView } from '../../../../../parts/block-view.tsx';
import { Shots } from '../../../../../parts/shots.tsx';

export const dynamicParams = false;
export const generateStaticParams = () => BLOCK_GROUPS.flatMap(({ id, blocks }) => Object.keys(blocks).map((block) => ({ group: id, block })));
type Props = { params: Promise<{ group: string; block: string }> };
const ALL = Object.fromEntries(BLOCKS) as Readonly<Record<string, Block>>;

export const generateMetadata = async ({ params }: Props) => {
  const { group, block } = await params;
  const { title, text } = ALL[block]!;
  return { title: `${title}, block`, description: `${text} A block to copy, in React, Vue, Svelte, and Angular.`, alternates: { canonical: `/blocks/${group}/${block}` } };
};

/** The basic components the block draws with. */
const madeOf = (id: string) => {
  const names = [...readFileSync(`${process.cwd()}/src/blocks/${id}.tsx`, 'utf8').matchAll(/import \{([^}]+)\} from '@flowact/g)].flatMap(([, list]) => list!.split(',').map((name) => name.trim()));
  return partsOf().map(({ name }) => name).filter((name) => names.includes(name));
};

export default async function Page({ params }: Props) {
  const { group, block: id } = await params;
  const block = ALL[id]!;
  const kind = KINDS.find(({ blocks }) => blocks.includes(id))!;
  const next = kind.blocks[(kind.blocks.indexOf(id) + 1) % kind.blocks.length]!;
  const parts = madeOf(id);
  return (
    <div className="page">
      <p className="back"><Link href={`/blocks/${group}#${kind.id}`}>{kind.title}</Link> <Link href={`/blocks/${group}/${next}`}>Next: {ALL[next]!.title}</Link></p>
      <h1 id={`${id}-title`}>{block.title}</h1>
      <p className="lead">{block.text}</p>
      <BlockView id={id} group={group} block={block} code={codeOfBlocks()[id]!} alone />
      {parts.length > 0 && <section className="made-of"><h2>Made of</h2><p>{parts.map((name) => <Link key={name} href={`/components/${name}`}>{name}</Link>)}</p></section>}
      <section><h2>More in {kind.title}</h2><Shots from="blocks" of={kind.blocks.filter((one) => one !== id).map((one) => ({ id: one, name: ALL[one]!.title, text: ALL[one]!.text, href: `/blocks/${group}/${one}` }))} /></section>
      <Toaster />
    </div>
  );
}
