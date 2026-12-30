import { sourceOf } from '../../../../source-text.ts';
import { WAY_NAMES } from '../../../../ways.ts';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => WAY_NAMES.map((view) => ({ view }));
export const GET = async (_request: Request, { params }: { params: Promise<{ view: string }> }) => sourceOf(`src/views/${(await params).view}.tsx`);
