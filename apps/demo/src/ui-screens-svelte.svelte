<!-- Whole screens made of the basic UI kit and the schedule components, Svelte. `?screen=` opens one. Copy a file of `screens-svelte/`. -->
<script lang="ts">
  import { Avatar, Sidebar, type SidebarEntry, SidebarTrigger, Toaster } from '@flowact/ui-svelte';
  import Analysis from './screens-svelte/analysis.svelte';
  import Booking from './screens-svelte/booking.svelte';
  import Dispatch from './screens-svelte/dispatch.svelte';
  import Factory from './screens-svelte/factory.svelte';
  import Login from './screens-svelte/login.svelte';
  import People from './screens-svelte/people.svelte';
  import Plans from './screens-svelte/plans.svelte';
  import Project from './screens-svelte/project.svelte';
  import Roster from './screens-svelte/roster.svelte';
  import Settings from './screens-svelte/settings.svelte';
  import Staffing from './screens-svelte/staffing.svelte';

  const SCREENS = { plans: Plans, dispatch: Dispatch, roster: Roster, factory: Factory, analysis: Analysis, staffing: Staffing, project: Project, people: People, booking: Booking, settings: Settings };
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

  let page = $state(new URLSearchParams(location.search).get('screen') ?? 'login');
  const Screen = $derived(SCREENS[page as keyof typeof SCREENS]);
  const go = (next: string) => {
    history.replaceState(null, '', `?screen=${next}`);
    page = next;
  };
</script>

{#if Screen}
  <Sidebar label="Main" items={PAGES} value={page} onNavigate={go}>
    {#snippet header()}Lakeside{/snippet}
    {#snippet footer()}<Avatar name="Ada Lovelace" size="sm" />{/snippet}
    <main class="screen">
      <SidebarTrigger />
      <Screen />
    </main>
  </Sidebar>
{:else}
  <Login onDone={() => go('project')} />
{/if}
<Toaster />
