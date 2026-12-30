/** Whole screens made of the basic UI kit and the schedule components, React. `?screen=` opens one. Copy a file of `screens/`. */
import { Avatar, Sidebar, type SidebarEntry, SidebarTrigger, Toaster } from '@flowact/ui-react';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Analysis } from './screens/analysis.tsx';
import { Booking } from './screens/booking.tsx';
import { Dispatch } from './screens/dispatch.tsx';
import { Factory } from './screens/factory.tsx';
import { Login } from './screens/login.tsx';
import { People } from './screens/people.tsx';
import { Plans } from './screens/plans.tsx';
import { Project } from './screens/project.tsx';
import { Roster } from './screens/roster.tsx';
import { Settings } from './screens/settings.tsx';
import { Staffing } from './screens/staffing.tsx';
import { queried } from './theme-query.ts';

// The project colors are the preset's chart colors.
if (!queried) applyPreset(document.documentElement, PRESETS[0]!, { mode: 'system' });

const SCREENS = { plans: Plans, dispatch: Dispatch, roster: Roster, factory: Factory, analysis: Analysis, staffing: Staffing, project: Project, people: People, booking: Booking, settings: Settings };
type Name = keyof typeof SCREENS;
const PAGES: readonly SidebarEntry[] = [
  { value: 'plans', label: 'Plans' },
  { value: 'dispatch', label: 'Dispatch' },
  { value: 'roster', label: 'Roster' },
  { value: 'factory', label: 'Factory' },
  { value: 'analysis', label: 'Deliveries' },
  { value: 'staffing', label: 'Staffing' },
  { value: 'project', label: 'Project' },
  { value: 'people', label: 'People' },
  { value: 'booking', label: 'Booking' },
  { type: 'separator' },
  { value: 'settings', label: 'Settings' },
];

function App() {
  const [page, setPage] = useState(() => new URLSearchParams(location.search).get('screen') ?? 'login');
  const go = (next: string) => {
    history.replaceState(null, '', `?screen=${next}`);
    setPage(next);
  };
  const Screen = SCREENS[page as Name];
  return (
    <>
      {Screen ? (
        <Sidebar label="Main" items={PAGES} value={page} onNavigate={go} header="Lakeside" footer={<Avatar name="Ada Lovelace" size="sm" />}>
          <main className="screen">
            <SidebarTrigger />
            <Screen />
          </main>
        </Sidebar>
      ) : (
        <Login onDone={() => go('project')} />
      )}
      <Toaster />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
