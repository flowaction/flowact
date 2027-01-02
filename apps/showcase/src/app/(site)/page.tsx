import Link from 'next/link';
import { BLOCKS } from '../../blocks.ts';
import { CHART_NAMES } from '../../chart-names.ts';
import { partsOf } from '../../index-of-parts.ts';
import { ChartPick } from '../../parts/chart-pick.tsx';
import { Frameworks } from '../../parts/frameworks.tsx';
import { Plan } from '../../parts/plan.tsx';
import { ScreenCards } from '../../parts/screen-cards.tsx';
import { ThemeCards } from '../../parts/theme-cards.tsx';
import { SCREEN_COUNT } from '../../screens.ts';
import { SetScene } from '../../parts/set-scene.tsx';

export const metadata = { alternates: { canonical: '/' } };
export default function Home() {
  const parts = partsOf().length;
  return (
    <>
      <Plan parts={parts} blocks={BLOCKS.length} />
      <section className="band">
        <h2>Start from a working template</h2>
        <p className="band-say">Open one, change its look, and take its code.</p>
        <ScreenCards names={['plans', 'factory', 'checkout', 'roster', 'assistant']} />
        <p className="band-more"><Link href="/screens">See {SCREEN_COUNT} templates</Link></p>
      </section>
      <section className="band">
        <h2>Components that belong together</h2>
        <p className="band-say">One size, one line, one color. Press and type.</p>
        <SetScene id="fields" />
        <p className="band-more"><Link href="/components">All {parts} components, in sets</Link> <Link href="/blocks">{BLOCKS.length} blocks to build a page from</Link></p>
      </section>
      <section className="band">
        <h2>Charts for plans, and the usual ones</h2>
        <ChartPick names={['burndown', 'stages', 'how-long', 'busy-hours']} />
        <p className="band-more"><Link href="/charts">All {CHART_NAMES.length} charts</Link></p>
      </section>
      <section className="band">
        <h2>One preset changes every view</h2>
        <p className="band-say">Press a look and this site wears it.</p>
        <ThemeCards names={['ocean', 'soft', 'retro', 'paper', 'nocturne', 'sunset', 'graphite', 'nature']} />
        <p className="band-more"><Link href="/themes">All looks</Link> <Link href="/create">Make one from your brand color</Link></p>
      </section>
      <section className="band band-code">
        <div>
          <h2>The same names in four frameworks</h2>
          <p className="band-say">The views also work in plain JavaScript. Records stay in the shape your app has them in.</p>
          <ul>
            <li><Link href="/components">Find one of {parts} components</Link></li>
            <li><Link href="/open">Open a Project, calendar, or Excel file</Link></li>
            <li><Link href="/scale">Time a million rows on your machine</Link></li>
          </ul>
        </div>
        <Frameworks />
      </section>
    </>
  );
}
