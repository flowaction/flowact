import { Scale } from '../../../parts/scale.tsx';

export const metadata = { title: 'How much it holds', description: 'Make up to a million rows in your own browser, then sort and scroll them in the grid with the times measured on your machine.', alternates: { canonical: '/scale' } };
export default function Page() {
  return (
    <div className="page is-wide">
      <h1>Up to a million rows, timed on your machine</h1>
      <p className="lead">The rows are made in this tab when you press, and the times below are measured here, not quoted from ours.</p>
      <Scale />
    </div>
  );
}
