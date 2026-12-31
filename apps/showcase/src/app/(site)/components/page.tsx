import { partsOf } from '../../../index-of-parts.ts';
import { PartsIndex } from '../../../parts/parts-index.tsx';

export const metadata = { title: 'Components' };
export default function Page() {
  const parts = partsOf();
  return (
    <div className="page">
      <h1>{parts.length} components, in sets that fit together</h1>
      <p className="lead">Each set runs in one scene: press, type, and drag. The names under it are the same in React, Vue, Svelte, and Angular.</p>
      <PartsIndex parts={parts} />
    </div>
  );
}
