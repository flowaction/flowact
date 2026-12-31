import { BLOCKS } from '../../../../blocks.ts';
import { sourceOf } from '../../../../source-text.ts';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => [...BLOCKS.map(([id]) => `${id}.tsx`), 'plan.ts', 'orders.ts'].map((file) => ({ file }));
export const GET = async (_request: Request, { params }: { params: Promise<{ file: string }> }) => sourceOf(`src/blocks/${(await params).file}`);
