import type { BundledLanguage } from 'shiki';
import { PRODUCT } from '../name.ts';
import { paint } from '../paint.ts';
import { CodeTabs } from './code-tabs.tsx';

const CODE = {
  React: `import { DatePicker, Field, Gantt } from '${PRODUCT}/react';

<Field label="Due date">
  <DatePicker value={due} onChange={setDue} />
</Field>
<Gantt store={store} fields={fields} calendar={calendar} columns={columns} />`,
  Vue: `<script setup>
import { DatePicker, Field, Gantt } from '${PRODUCT}/vue';
</script>

<template>
  <Field label="Due date">
    <DatePicker v-model="due" />
  </Field>
  <Gantt :store :fields :calendar :columns />
</template>`,
  Svelte: `<script>
  import { DatePicker, Field, Gantt } from '${PRODUCT}/svelte';
</script>

<Field label="Due date">
  <DatePicker bind:value={due} />
</Field>
<Gantt store={store} fields={fields} calendar={calendar} columns={columns} />`,
  Angular: `import { Component } from '@angular/core';
import { DatePicker, Field, Gantt } from '${PRODUCT}/angular';

@Component({
  selector: 'app-plan',
  imports: [DatePicker, Field, Gantt],
  template: \`
    <fs-field label="Due date">
      <fs-date-picker [value]="due" (valueChange)="due = $event" />
    </fs-field>
    <fs-gantt [store]="store" [fields]="fields" [calendar]="calendar" [columns]="columns" />
  \`,
})
export class Plan { /* due, store, fields, calendar, columns */ }`,
  'No framework': `import { createGantt } from '${PRODUCT}/gantt';

createGantt(document.querySelector('#gantt'), { store, fields, calendar, columns });`,
};

const LANGUAGE: Readonly<Record<string, BundledLanguage>> = { React: 'tsx', Vue: 'vue', Svelte: 'svelte', Angular: 'angular-ts', 'No framework': 'ts' };

/** One piece of code in several frameworks. */
export const Frameworks = async ({ code = CODE }: { code?: Readonly<Record<string, string>> }) => (
  <CodeTabs code={Object.fromEntries(await Promise.all(Object.entries(code).map(async ([name, text]) => [name, await paint(text, LANGUAGE[name]!)])))} />
);
