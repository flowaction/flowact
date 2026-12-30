'use client';
import { CopyButton, TabPanel, Tabs } from '@flowact/ui-react';
import { PRODUCT } from '../name.ts';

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
  Angular: `import { DatePicker, Field, Gantt } from '${PRODUCT}/angular';

<fs-field label="Due date">
  <fs-date-picker [value]="due" (valueChange)="due = $event" />
</fs-field>
<fs-gantt [store]="store" [fields]="fields" [calendar]="calendar" [columns]="columns" />`,
  'No framework': `import { createGantt } from '${PRODUCT}/gantt';

createGantt(document.querySelector('#gantt'), { store, fields, calendar, columns });`,
};

/** One piece of code in several frameworks. */
export const CodeTabs = ({ code }: { code: Readonly<Record<string, string>> }) => (
  <Tabs className="frameworks" label="Framework" defaultValue="React" items={Object.keys(code).map((name) => ({ value: name, label: name }))}>
    {Object.entries(code).map(([name, text]) => (
      <TabPanel key={name} value={name}><div className="take"><CopyButton value={text} showLabel /><pre tabIndex={0}><code>{text}</code></pre></div></TabPanel>
    ))}
  </Tabs>
);

export const Frameworks = () => <CodeTabs code={CODE} />;
