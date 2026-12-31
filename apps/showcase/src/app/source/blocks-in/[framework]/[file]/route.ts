import { filesIn } from '../../../../../block-files.ts';
import { sourceOf } from '../../../../../source-text.ts';

/** The blocks as they are written for the other frameworks. */
export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => (['vue', 'svelte', 'angular'] as const).flatMap((framework) => filesIn(framework).map((file) => ({ framework, file })));
export const GET = async (_request: Request, { params }: { params: Promise<{ framework: string; file: string }> }) => {
  const { framework, file } = await params;
  return sourceOf(`../demo/src/blocks/${framework}/${file}`);
};
