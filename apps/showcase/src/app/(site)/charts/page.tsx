import { CHART_NAMES } from '../../../chart-names.ts';
import { ChartWall } from '../../../parts/chart-wall.tsx';

export const metadata = { title: 'Charts', description: `${CHART_NAMES.length} charts that read plain rows, from bars and lines to a Sankey and a treemap, each with its code.`, alternates: { canonical: '/charts' } };
export default function Page() {
  return (
    <div className="page">
      <h1>Every chart answers a question</h1>
      <p className="lead">{CHART_NAMES.length} charts that read plain rows. Point at them, move along them with the arrow keys, or give all of them new numbers at once. The numbers are made up.</p>
      <ChartWall />
    </div>
  );
}
