import { partsOf } from '../../../index-of-parts.ts';
import { PartsIndex } from '../../../parts/parts-index.tsx';

export const metadata = { title: 'Components' };
export default function Page() {
  const parts = partsOf();
  return (
    <div className="page">
      <h1>{parts.length} components, in sets that fit together</h1>
      <p className="lead">The same names in React, Vue, Svelte, and Angular. Open one to try it and read its code, or see each set at work in one scene.</p>
      <PartsIndex parts={parts} />
    </div>
  );
}
