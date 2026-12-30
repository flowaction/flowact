import { Scale } from '../../../parts/scale.tsx';

export const metadata = { title: 'How much it holds' };
export default function Page() {
  return (
    <div className="page is-wide">
      <h1>Up to a million rows, timed on your machine</h1>
      <p className="lead">The rows are made in this tab when you press, and the times below are measured here, not quoted from ours.</p>
      <Scale />
    </div>
  );
}
