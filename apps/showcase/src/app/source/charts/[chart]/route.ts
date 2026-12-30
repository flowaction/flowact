import { CHART_NAMES } from '../../../../chart-names.ts';
import { sourceOf } from '../../../../source-text.ts';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => CHART_NAMES.map((chart) => ({ chart }));
export const GET = async (_request: Request, { params }: { params: Promise<{ chart: string }> }) => sourceOf(`src/charts/${(await params).chart}.tsx`);
