import { Maker } from '../../../parts/maker.tsx';

export const metadata = { title: 'Make a look' };
export default function Page() {
  return (
    <div className="page">
      <h1>Make it look like yours</h1>
      <p className="lead">Every choice reaches the whole kit at once, from a button to the today line of a plan. This site wears it too.</p>
      <Maker />
    </div>
  );
}
