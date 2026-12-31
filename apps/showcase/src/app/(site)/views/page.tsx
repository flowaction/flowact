import { Ways } from '../../../parts/ways.tsx';
import { WAY_NAMES } from '../../../ways.ts';

export const metadata = { title: 'Gantt & grid', description: 'One list of tasks as a Gantt chart, a grid, a board, a calendar, and more. Change a task in one view, and it is changed in all of them.', alternates: { canonical: '/views' } };
export default function Page() {
  return (
    <div className="page">
      <h1>One plan, {WAY_NAMES.length} ways to see it</h1>
      <p className="lead">All of them read the same list of tasks. Change something in one, pick another question, and your change is there. A plan can be long: <a href="/scale">try a million rows</a>.</p>
      <Ways />
    </div>
  );
}
