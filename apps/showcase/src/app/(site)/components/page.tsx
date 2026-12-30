import { partsOf } from '../../../index-of-parts.ts';
import { PartsStage } from '../../../parts/parts-stage.tsx';
import { PartsIndex } from '../../../parts/parts-index.tsx';

export const metadata = { title: 'Components' };
export default function Page() {
  return (
    <div className="page">
      <h1>Every component, by name</h1>
      <p className="lead">All of them are running below: press, type, and drag. The names are the same in React, Vue, Svelte, and Angular.</p>
      <PartsStage />
      <PartsIndex parts={partsOf()} />
    </div>
  );
}
