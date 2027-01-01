<!-- Kept versions of a plan: what changed since one, and a way back to all of it or to the tasks you choose. -->
<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import {
  type GanttFields,
  type PlanOptions,
  planRestore,
  planSpans,
  planTable,
} from '@flowact/gantt';
import { Gantt, Grid } from '@flowact/vue';
import {
  Button,
  Dialog,
  Field,
  Form,
  Input,
  Select,
  Stack,
  Text,
} from '@flowact/ui-vue';
import {
  at,
  calendar,
  columns,
  DAY,
  fields,
  lanes,
  makePlan,
  type Task,
} from './plan.ts';

const TODAY = at(1, 19, 8);
const plan: PlanOptions<Task> = {
  fields: { ...fields, assignments: 'who' },
  getId: (one) => one.id,
  calendar,
  resources: { records: lanes.records },
  zone: 'UTC',
  locale: 'en-US',
};
/** A plan, the versions you keep of it, and two days of glass and one more task since the first. */
const start = () => {
  const { store, scheduler } = makePlan();
  const now = () => store.ids().map((id) => store.get(id)!);
  const kept = new Map([['As agreed', now()]]);
  store.transact((draft) => draft.update('glass', { duration: 8 * DAY }));
  kept.set('More glass', now());
  store.transact(
    (draft) => (
      draft.update('lights', { name: 'Hang the new lights' }),
      draft.remove('heating')
    )
  );
  const dates = new Map(
    [...kept].map(([name, records]) => [name, planSpans(records, plan)])
  );
  const both: GanttFields<Task> = {
    ...plan.fields,
    baselines: (one) =>
      [...dates].flatMap(([key, spans]) => {
        const was = spans.get(one.id);
        return was ? [{ key, start: was.start, end: was.end }] : [];
      }),
  };
  const keep = (name: string) => {
    kept.set(name, now());
    dates.set(name, planSpans(now(), plan));
  };
  return { store, scheduler, now, kept, both, keep };
};

const { store, scheduler, now, kept, both, keep } = start();
const names = shallowRef<readonly string[]>([...kept.keys()]);
const name = ref('As agreed');
const records = shallowRef<readonly Task[]>(now());
const chosen = shallowRef<readonly (string | number)[]>([]);
const naming = ref(false);
const said = ref('');
onUnmounted(
  store.subscribe(() => {
    records.value = now();
    chosen.value = [];
    said.value = '';
  })
);
const table = computed(() => planTable(kept.get(name.value)!, records.value, plan));
const back = (ids?: readonly (string | number)[]) => {
  const done = planRestore(store, kept.get(name.value)!, {
    ...plan,
    ...(ids && { ids }),
  });
  said.value = [done.text, ...(done.ok ? done.left.map(({ text }) => text) : [])].join(
    '. '
  );
};
const choose = ({
  ids,
}: {
  readonly ids?: readonly (string | number)[] | undefined;
}) => {
  chosen.value = ids ?? [];
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Select
        aria-label="Compare with"
        :items="names.map((one) => ({ value: one, label: one }))"
        :model-value="name"
        @update:model-value="
          (next: string | null) => {
            if (next) {
              name = next;
              chosen = [];
              said = '';
            }
          }
        "
      />
      <Dialog title="Keep the plan as it is" size="sm" v-model:open="naming">
        <template #trigger="props">
          <Button v-bind="props">Keep this version</Button>
        </template>
        <template #default>
          <Form
            @submit="
              (values) => {
                const made = String(values['name']);
                keep(made);
                names = [...kept.keys()];
                name = made;
                said = '';
                naming = false;
              }
            "
          >
            <Stack :gap="4">
              <Field label="Name" name="name" required><Input /></Field>
              <Button type="submit" variant="primary">Keep it</Button>
            </Stack>
          </Form>
        </template>
      </Dialog>
      <Button
        :disabled="!chosen.length"
        @press="
          back(
            table.rows.filter((row) => chosen.includes(row.id)).map((row) => row.task)
          )
        "
      >
        Put back the chosen
      </Button>
      <Button :disabled="!table.rows.length" @press="back()">Put back all</Button>
    </Stack>
    <Text role="status" size="sm" tone="muted">
      {{
        said ||
        `${table.changes.length} ${table.changes.length === 1 ? 'task is' : 'tasks are'} not as in ${name}`
      }}
    </Text>
    <div style="height: 330px">
      <Gantt
        :store="store"
        :fields="both"
        :scheduler="scheduler"
        :calendar="calendar"
        :columns="columns"
        tree-column="name"
        :grid-width="180"
        zoom="week"
        :baselines="[{ key: name, name }]"
        :now="() => TODAY"
        zone="UTC"
        locale="en-US"
        label="The plan over a version"
      />
    </div>
    <div style="height: 260px">
      <Grid
        :source="table.source"
        :query="table.query"
        :columns="table.columns"
        checkbox-selection
        :selection="chosen"
        @selection-change="choose"
        label="What changed"
        locale="en-US"
      />
    </div>
  </Stack>
</template>
