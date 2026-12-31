import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Column,
  Columns,
  Field,
  FieldGroup,
  Heading,
  Input,
  Select,
  Stack,
  Switch,
  TabNav,
  toast,
} from '@flowact/ui-angular';

const PAGES = [
  { value: 'you', label: 'You', href: '#you' },
  { value: 'project', label: 'Project', href: '#project' },
  { value: 'language', label: 'Language', href: '#language' },
];
const FIRST = {
  name: 'Hana Seo',
  title: 'Site lead',
  project: 'Greenhouse retrofit',
  open: true,
  language: 'en',
  week: 'monday',
};
const KEYS: Readonly<Record<string, readonly (keyof typeof FIRST)[]>> = {
  you: ['name', 'title'],
  project: ['project', 'open'],
  language: ['language', 'week'],
};
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'de', label: 'German' },
];
const WEEKS = [
  { value: 'monday', label: 'Monday' },
  { value: 'sunday', label: 'Sunday' },
];

/** Settings with their own menu on the side. A page with changes says so, and waits for you to save. */
@Component({
  selector: 'app-settings-layout',
  imports: [
    Badge,
    Button,
    Column,
    Columns,
    Field,
    FieldGroup,
    Heading,
    Input,
    Select,
    Stack,
    Switch,
    TabNav,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 4 }" [gap]="6">
      <div fsColumn>
        <fs-tab-nav
          label="Settings"
          [items]="PAGES"
          [value]="page()"
          (navigate)="$event.event.preventDefault(); page.set($event.value)"
          style="flex-direction: column; align-items: stretch"
        />
      </div>
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <div fsStack [gap]="5" style="max-inline-size: 520px">
          <div
            fsStack
            direction="row"
            [gap]="2"
            align="center"
            style="min-block-size: 28px"
          >
            <h3 fsHeading [size]="3">{{ text() }}</h3>
            @if (changed(page())) {
              <span fsBadge size="sm" tone="warning">Not saved</span>
            }
          </div>
          <div fsFieldGroup>
            @if (page() === 'you') {
              <fs-field label="Name">
                <input
                  fsInput
                  [value]="now().name"
                  (valueChange)="put({ name: $event })"
                />
              </fs-field>
              <fs-field label="Title" description="Others see it beside your name.">
                <input
                  fsInput
                  [value]="now().title"
                  (valueChange)="put({ title: $event })"
                />
              </fs-field>
            }
            @if (page() === 'project') {
              <fs-field label="Name of the project">
                <input
                  fsInput
                  [value]="now().project"
                  (valueChange)="put({ project: $event })"
                />
              </fs-field>
              <fs-switch
                label="Everyone here can open it"
                [checked]="now().open"
                (checkedChange)="put({ open: $event })"
              />
            }
            @if (page() === 'language') {
              <fs-field label="Language">
                <fs-select
                  [items]="LANGUAGES"
                  [value]="now().language"
                  (valueChange)="$event && put({ language: $event })"
                />
              </fs-field>
              <fs-field label="A week starts on">
                <fs-select
                  [items]="WEEKS"
                  [value]="now().week"
                  (valueChange)="$event && put({ week: $event })"
                />
              </fs-field>
            }
          </div>
          <div fsStack direction="row" [gap]="2">
            <button
              fsButton
              variant="primary"
              [disabled]="!changed(page())"
              (press)="saved.set(now()); toast.success('Saved')"
            >
              Save
            </button>
            <button
              fsButton
              variant="ghost"
              [disabled]="!changed(page())"
              (press)="now.set(saved())"
            >
              Undo
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SettingsLayout {
  protected readonly PAGES = PAGES;
  protected readonly LANGUAGES = LANGUAGES;
  protected readonly WEEKS = WEEKS;
  protected readonly toast = toast;
  protected readonly page = signal('you');
  protected readonly saved = signal(FIRST);
  protected readonly now = signal(FIRST);
  protected readonly put = (next: Partial<typeof FIRST>) => {
    this.now.set({ ...this.now(), ...next });
  };
  protected readonly changed = (id: string) =>
    KEYS[id]!.some((key) => this.now()[key] !== this.saved()[key]);
  protected readonly text = computed(
    () => PAGES.find(({ value }) => value === this.page())!.label
  );
}
