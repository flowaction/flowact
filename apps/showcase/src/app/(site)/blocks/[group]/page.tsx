import { Toaster } from '@flowact/ui-react';
import Link from 'next/link';
import { type Block, BLOCK_GROUPS } from '../../../../blocks.ts';
import { BlockView } from '../../../../parts/block-view.tsx';

export const dynamicParams = false;
export const generateStaticParams = () => BLOCK_GROUPS.map(({ id }) => ({ group: id }));
type Props = { params: Promise<{ group: string }> };
const groupOf = async (params: Props['params']) => {
  const { group } = await params;
  return BLOCK_GROUPS.find(({ id }) => id === group)!;
};
export const generateMetadata = async ({ params }: Props) => ({ title: `${(await groupOf(params)).title}, blocks` });

export default async function Page({ params }: Props) {
  const { id, title, text, blocks } = await groupOf(params);
  return (
    <div className="page">
      <h1>{title}</h1>
      <p className="lead">{text}</p>
      <div className="ask"><nav aria-label="Groups"><Link href="/blocks">All blocks</Link>{BLOCK_GROUPS.map((one) => <Link key={one.id} href={`/blocks/${one.id}`} aria-current={one.id === id ? 'page' : undefined}>{one.title}</Link>)}</nav></div>
      {Object.entries<Block>(blocks).map(([name, block]) => <BlockView key={name} id={name} block={block} />)}
      <Toaster />
    </div>
  );
}
