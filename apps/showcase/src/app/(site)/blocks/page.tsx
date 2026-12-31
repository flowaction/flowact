import { BLOCKS } from '../../../blocks.ts';
import { BlocksIndex } from '../../../parts/blocks-index.tsx';

export const metadata = { title: 'Blocks' };
export default function Page() {
  return (
    <div className="page">
      <h1>Blocks to build a page from</h1>
      <p className="lead">{BLOCKS.length} pieces where several components already work together. Try one, look at it on a phone, then copy its file into your app. In React.</p>
      <BlocksIndex />
    </div>
  );
}
