import { BLOCKS } from '../../../../blocks.ts';
import { type Framework, FRAMEWORKS, registryFile } from '../../../../registry.ts';

/** The blocks for a command that writes them into an app: /r/vue/filter-builder.json, and /r/vue/registry.json for the list. */
export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => FRAMEWORKS.flatMap((framework) => ['registry', ...BLOCKS.map(([id]) => id)].map((id) => ({ framework, file: `${id}.json` })));
export const GET = async (_request: Request, { params }: { params: Promise<{ framework: string; file: string }> }) => {
  const { framework, file } = await params;
  return Response.json(await registryFile(framework as Framework, file.slice(0, -'.json'.length)));
};
