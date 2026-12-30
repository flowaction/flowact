import Link from 'next/link';
import { partsOf } from '../../index-of-parts.ts';
import { Frameworks } from '../../parts/frameworks.tsx';
import { PartsStage } from '../../parts/parts-stage.tsx';
import { Plan } from '../../parts/plan.tsx';
import { ScreenCards } from '../../parts/screen-cards.tsx';
import { ThemeCards } from '../../parts/theme-cards.tsx';
import { SCREENS } from '../../screens.ts';
import { Wall } from '../../parts/wall.tsx';
import { CHART_NAMES } from '../../chart-names.ts';

/** What a page about time needs first, then what any app needs. Names from the package, so the list stays true. */
const FEATURED = ['DatePicker', 'Combobox', 'Sidebar', 'CommandDialog', 'Toaster', 'Stepper', 'TreeView', 'FileUpload', 'TagsInput', 'Questionnaire', 'ColorPicker', 'Carousel', 'Resizable', 'HoverCard'];

export default function Home() {
  const parts = partsOf();
  const names = new Set(parts.map((part) => part.name));
  return (
    <>
      <Plan />
      <section className="band">
        <h2>All of this is open source. <span>{CHART_NAMES.length} charts, 7 data views and {parts.length} basic components, in one package.</span></h2>
        <Wall />
      </section>
      <section className="band">
        <h2>Start from a whole screen. <span>{Object.keys(SCREENS).length} of them, from a shop to a factory. Each one runs, and each one is a file you can take.</span></h2>
        <ScreenCards names={['shop', 'market', 'plans', 'today', 'plant']} />
        <p className="band-more"><Link href="/screens">All {Object.keys(SCREENS).length} screens</Link></p>
      </section>
      <section className="band is-dark">
        <h2>One choice repaints all of it. <span>30 presets, or your own brand color with its contrast checked.</span></h2>
        <ThemeCards names={['ocean', 'soft', 'retro', 'paper', 'nocturne', 'sunset', 'graphite', 'nature']} />
        <p className="band-more"><Link href="/themes">All the looks</Link> <Link href="/create">Make your own</Link></p>
      </section>
      <section className="band">
        <h2>The rest of the app is here too. <span>{parts.length} basic components that wear the same look.</span></h2>
        <PartsStage />
        <p className="names">
          {FEATURED.filter((name) => names.has(name)).map((name) => <span key={name}>{name}</span>)}
          <Link href="/components">Find one by name</Link>
        </p>
      </section>
      <section className="band">
        <h2>Same names in four frameworks. <span>Or in none: every view also starts with one function call.</span></h2>
        <Frameworks />
      </section>
      <section className="band">
        <h2>Nothing is kept behind a price. <span>Scheduling, export, and file exchange come in the same package, under the same license.</span></h2>
        <p className="band-open"><Link href="/open">Drop in a plan, a calendar, or a spreadsheet of your own</Link> and see it drawn, without an account and without an upload.</p>
        <dl className="facts">
          <div><dt>Plans that calculate</dt><dd>Dependencies, constraints, work calendars, critical path, and baselines, worked out in the browser.</dd></div>
          <div><dt>Files that open elsewhere</dt><dd>Microsoft Project XML and iCalendar in and out. Excel, PDF, SVG, and PNG out.</dd></div>
          <div><dt>Your data stays yours</dt><dd>Plain local records are enough. No component calls the network, and there is no telemetry.</dd></div>
          <div><dt>Not released yet</dt><dd>Version 0.1.0 comes first to npm. Until 1.0.0 a minor version may change names.</dd></div>
        </dl>
      </section>
    </>
  );
}
