import { ButtonLink } from '@flowact/ui-react';
import { LOOK_NAMES } from '../../../house.ts';
import { ThemeCards } from '../../../parts/theme-cards.tsx';

export const metadata = { title: 'Themes', description: `${LOOK_NAMES.length} looks for the whole kit, each in light and dark. Press one, and every view and component on the site wears it.`, alternates: { canonical: '/themes' } };
export default function Page() {
  return (
    <div className="page">
      <h1>{LOOK_NAMES.length} looks, light and dark</h1>
      <p className="lead">Press one, and this whole site wears it: the plan, the charts, every template. Then make one of your own from any of them, and take it along as code, CSS, or a token file for a design tool.</p>
      <p className="lead-act"><ButtonLink href="/create" variant="primary">Make your own look</ButtonLink></p>
      <ThemeCards />
    </div>
  );
}
