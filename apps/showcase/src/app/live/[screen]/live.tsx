'use client';
/** One example screen alone on a page. The site shows it in a frame, so its layout, its focus and its look are its own. */
import { Toaster } from '@flowact/ui-react';
import { type ComponentType, useEffect, useState } from 'react';
import { useSentLook } from '../sent-look.ts';
import { SCREENS, type ScreenName } from '../../../screens.ts';

const FILES: Record<ScreenName, () => Promise<ComponentType>> = {
  shop: () => import('../../../templates/shop.tsx').then((m) => m.Shop),
  market: () => import('../../../templates/market.tsx').then((m) => m.Market),
  today: () => import('../../../templates/today.tsx').then((m) => m.Today),
  plant: () => import('../../../templates/plant.tsx').then((m) => m.Plant),
  help: () => import('../../../templates/help.tsx').then((m) => m.Help),
  plans: () => import('../../../../../demo/src/screens/plans.tsx').then((m) => m.Plans),
  dispatch: () => import('../../../../../demo/src/screens/dispatch.tsx').then((m) => m.Dispatch),
  roster: () => import('../../../../../demo/src/screens/roster.tsx').then((m) => m.Roster),
  factory: () => import('../../../../../demo/src/screens/factory.tsx').then((m) => m.Factory),
  analysis: () => import('../../../../../demo/src/screens/analysis.tsx').then((m) => m.Analysis),
  staffing: () => import('../../../../../demo/src/screens/staffing.tsx').then((m) => m.Staffing),
  project: () => import('../../../../../demo/src/screens/project.tsx').then((m) => m.Project),
  people: () => import('../../../../../demo/src/screens/people.tsx').then((m) => m.People),
  booking: () => import('../../../../../demo/src/screens/booking.tsx').then((m) => m.Booking),
  settings: () => import('../../../../../demo/src/screens/settings.tsx').then((m) => m.Settings),
  login: () => import('../../../../../demo/src/screens/login.tsx').then((m) => () => <m.Login onDone={() => {}} />),
};

export function Live({ name }: { name: ScreenName }) {
  const [Screen, setScreen] = useState<ComponentType>();
  useSentLook();
  useEffect(() => {
    void FILES[name]().then((found) => setScreen(() => found));
  }, [name]);
  // The sign-in screen is a whole page with a main of its own.
  const Around = name === 'login' ? 'div' : 'main';
  return (
    <Around className={`screen is-${name}`} aria-busy={!Screen}>
      {Screen ? <Screen /> : <p role="status">Loading {SCREENS[name].title}</p>}
      <Toaster />
    </Around>
  );
}
