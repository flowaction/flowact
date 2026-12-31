import { Toaster } from '@flowact/ui-react';
import Link from 'next/link';
import { type Block, BLOCK_GROUPS } from '../../../../blocks.ts';
import { codeOfBlocks } from '../../../../block-files.ts';
import { KINDS } from '../../../../kinds.ts';
import { BlockView } from '../../../../parts/block-view.tsx';
import { GroupRail } from '../../../../parts/group-rail.tsx';

export const dynamicParams = false;
export const generateStaticParams = () => BLOCK_GROUPS.map(({ id }) => ({ group: id }));
type Props = { params: Promise<{ group: string }> };
const groupOf = async (params: Props['params']) => {
  const { group } = await params;
  return BLOCK_GROUPS.find(({ id }) => id === group)!;
};
export const generateMetadata = async ({ params }: Props) => {
  const { id, title, text } = await groupOf(params);
  return { title: `${title}, blocks`, description: `${text} Blocks to copy, in React, Vue, Svelte, and Angular.`, alternates: { canonical: `/blocks/${id}` } };
};

export default async function Page({ params }: Props) {
  const { id, title, text, ...group } = await groupOf(params);
  const blocks: Readonly<Record<string, Block>> = group.blocks;
  const code = codeOfBlocks();
  const kinds = KINDS.filter((kind) => kind.in === id);
  return (
    <div className="page">
      <h1>{title}</h1>
      <p className="lead">{text}</p>
      <div className="ask"><nav aria-label="Groups"><Link href="/blocks">All blocks</Link>{BLOCK_GROUPS.map((one) => <Link key={one.id} href={`/blocks/${one.id}`} aria-current={one.id === id ? 'page' : undefined}>{one.title}</Link>)}</nav></div>
      <div className="railed">
        <GroupRail stops={kinds.map((kind) => ({ id: kind.id, title: kind.title, blocks: kind.blocks.map((name) => ({ id: name, title: blocks[name]!.title })) }))} />
        <div>{kinds.map((kind) => (
          <section key={kind.id} id={kind.id} className="kind" aria-labelledby={`${kind.id}-title`}>
            <h2 id={`${kind.id}-title`}>{kind.title}</h2>
            {kind.blocks.map((name) => <BlockView key={name} id={name} group={id} block={blocks[name]!} code={code[name]!} />)}
          </section>
        ))}</div>
      </div>
      <Toaster />
    </div>
  );
}
