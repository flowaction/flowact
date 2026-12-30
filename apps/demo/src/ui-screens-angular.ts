/** Whole screens made of the basic UI kit and the schedule components, Angular. `?screen=` opens one. Copy a file of `screens-angular/`. */
import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Avatar, Sidebar, type SidebarEntry, SidebarFooter, SidebarHeader, SidebarTrigger, Toaster } from '@flowact/ui-angular';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { Analysis } from './screens-angular/analysis.ts';
import { Booking } from './screens-angular/booking.ts';
import { Dispatch } from './screens-angular/dispatch.ts';
import { Factory } from './screens-angular/factory.ts';
import { Login } from './screens-angular/login.ts';
import { People } from './screens-angular/people.ts';
import { Plans } from './screens-angular/plans.ts';
import { Project } from './screens-angular/project.ts';
import { Roster } from './screens-angular/roster.ts';
import { Settings } from './screens-angular/settings.ts';
import { Staffing } from './screens-angular/staffing.ts';
import { queried } from './theme-query.ts';

// The project colors are the preset's chart colors.
if (!queried) applyPreset(document.documentElement, PRESETS[0]!, { mode: 'system' });

const SCREENS = ['plans', 'dispatch', 'roster', 'factory', 'analysis', 'staffing', 'project', 'people', 'booking', 'settings'];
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

// Each screen sits on its own <main>, so its parts are direct children of `.screen`, as the layout rules need.
@Component({
  selector: 'demo-app',
  imports: [Analysis, Avatar, Booking, Dispatch, Factory, Login, People, Plans, Project, Roster, Settings, Sidebar, SidebarFooter, SidebarHeader, SidebarTrigger, Staffing, Toaster],
  template: `
    @if (known()) {
      <fs-sidebar label="Main" [items]="pages" [value]="page()" (navigate)="go($event.value)">
        <ng-template fsSidebarHeader>Lakeside</ng-template>
        <ng-template fsSidebarFooter><fs-avatar name="Ada Lovelace" size="sm" /></ng-template>
        @switch (page()) {
          @case ('plans') {
            <main demoPlans class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('dispatch') {
            <main demoDispatch class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('roster') {
            <main demoRoster class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('factory') {
            <main demoFactory class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('analysis') {
            <main demoAnalysis class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('staffing') {
            <main demoStaffing class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('project') {
            <main demoProject class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('people') {
            <main demoPeople class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('booking') {
            <main demoBooking class="screen"><button fsSidebarTrigger></button></main>
          }
          @case ('settings') {
            <main demoSettings class="screen"><button fsSidebarTrigger></button></main>
          }
        }
      </fs-sidebar>
    } @else {
      <main demoLogin class="screen-login" (done)="go('project')"></main>
    }
    <fs-toaster />
  `,
})
class App {
  readonly pages = PAGES;
  readonly page = signal(new URLSearchParams(location.search).get('screen') ?? 'login');
  readonly known = computed(() => SCREENS.includes(this.page()));

  go(next: string): void {
    history.replaceState(null, '', `?screen=${next}`);
    this.page.set(next);
  }
}

void createApplication({ providers: [provideZonelessChangeDetection()] }).then((app) => app.bootstrap(App, document.getElementById('root') as HTMLElement));
