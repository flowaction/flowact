import Link from 'next/link';
import { BLOCKS } from '../../../blocks.ts';
import { KINDS } from '../../../kinds.ts';
import { BlockLead } from '../../../parts/block-view.tsx';
import { BlocksIndex } from '../../../parts/blocks-index.tsx';

export const metadata = { title: 'Blocks' };
export default function Page() {
  return (
    <div className="page">
      <header className="block-lead">
        <div>
          <h1>{BLOCKS.length} blocks to build a page from</h1>
          <p className="lead">Several components that already work together, in {KINDS.length} categories. Try one, look at it on a phone, then copy its file into your app. In React.</p>
          <Link href="/blocks/schedule#schedule-toolbar">Get the schedule toolbar</Link>
        </div>
        <BlockLead id="schedule-toolbar" />
      </header>
      <BlocksIndex />
    </div>
  );
}
