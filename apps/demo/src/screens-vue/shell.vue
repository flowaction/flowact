<!-- The app around the screens: the sidebar, the page it is on, and where toasts show. -->
<script setup lang="ts">
import { Avatar, Sidebar, type SidebarEntry, SidebarTrigger, Toaster } from '@flowact/ui-vue';
import { type Component, computed, ref } from 'vue';
import Analysis from './analysis.vue';
import Booking from './booking.vue';
import Dispatch from './dispatch.vue';
import Factory from './factory.vue';
import Login from './login.vue';
import People from './people.vue';
import Plans from './plans.vue';
import Project from './project.vue';
import Roster from './roster.vue';
import Settings from './settings.vue';
import Staffing from './staffing.vue';

const SCREENS: Readonly<Record<string, Component>> = { plans: Plans, dispatch: Dispatch, roster: Roster, factory: Factory, analysis: Analysis, staffing: Staffing, project: Project, people: People, booking: Booking, settings: Settings };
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

const page = ref(new URLSearchParams(location.search).get('screen') ?? 'login');
const screen = computed(() => SCREENS[page.value]);
const go = (next: string) => {
  history.replaceState(null, '', `?screen=${next}`);
  page.value = next;
};
</script>

<template>
  <Sidebar v-if="screen" label="Main" :items="PAGES" :value="page" @navigate="go">
    <template #header>Lakeside</template>
    <template #footer><Avatar name="Ada Lovelace" size="sm" /></template>
    <main class="screen">
      <SidebarTrigger />
      <component :is="screen" />
    </main>
  </Sidebar>
  <Login v-else @done="go('project')" />
  <Toaster />
</template>
