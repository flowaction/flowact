<!-- Kept versions of a plan: what changed since one, and a way back to all of it or to the tasks you choose. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    type GanttFields,
    type PlanOptions,
    planRestore,
    planSpans,
    planTable,
  } from '@flowact/gantt';
  import { Gantt, Grid } from '@flowact/svelte';
  import {
    Button,
    Dialog,
    Field,
    Form,
    Input,
    Select,
    Stack,
    Text,
  } from '@flowact/ui-svelte';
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
  let names = $state.raw<readonly string[]>([...kept.keys()]);
  let name = $state('As agreed');
  let records = $state.raw<readonly Task[]>(now());
  let chosen = $state.raw<readonly (string | number)[]>([]);
  let naming = $state(false);
  let said = $state('');
  onMount(() =>
    store.subscribe(() => {
      records = now();
      chosen = [];
      said = '';
    })
  );
  const table = $derived(planTable(kept.get(name)!, records, plan));
  const back = (ids?: readonly (string | number)[]) => {
    const done = planRestore(store, kept.get(name)!, { ...plan, ...(ids && { ids }) });
    said = [done.text, ...(done.ok ? done.left.map(({ text }) => text) : [])].join(
      '. '
    );
  };
  const choose = ({
    ids,
  }: {
    readonly ids?: readonly (string | number)[] | undefined;
  }) => {
    chosen = ids ?? [];
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={2} align="center" wrap>
    <Select
      aria-label="Compare with"
      items={names.map((one) => ({ value: one, label: one }))}
      value={name}
      onChange={(next) => {
        if (next) {
          name = next;
          chosen = [];
          said = '';
        }
      }}
    />
    <Dialog
      title="Keep the plan as it is"
      size="sm"
      open={naming}
      onOpenChange={(next: boolean) => {
        naming = next;
      }}
    >
      {#snippet trigger(props)}
        <Button {...props}>Keep this version</Button>
      {/snippet}
      <Form
        onSubmit={(values) => {
          const made = String(values['name']);
          keep(made);
          names = [...kept.keys()];
          name = made;
          said = '';
          naming = false;
        }}
      >
        <Stack gap={4}>
          <Field label="Name" name="name" required><Input /></Field>
          <Button type="submit" variant="primary">Keep it</Button>
        </Stack>
      </Form>
    </Dialog>
    <Button
      disabled={!chosen.length}
      onPress={() =>
        back(
          table.rows.filter((row) => chosen.includes(row.id)).map((row) => row.task)
        )}
    >
      Put back the chosen
    </Button>
    <Button disabled={!table.rows.length} onPress={() => back()}>Put back all</Button>
  </Stack>
  <Text role="status" size="sm" tone="muted">
    {said ||
      `${table.changes.length} ${table.changes.length === 1 ? 'task is' : 'tasks are'} not as in ${name}`}
  </Text>
  <div style="height: 330px">
    <Gantt
      {store}
      fields={both}
      {scheduler}
      {calendar}
      {columns}
      treeColumn="name"
      gridWidth={180}
      zoom="week"
      baselines={[{ key: name, name }]}
      now={() => TODAY}
      zone="UTC"
      locale="en-US"
      label="The plan over a version"
    />
  </div>
  <div style="height: 260px">
    <Grid
      source={table.source}
      query={table.query}
      columns={table.columns}
      checkboxSelection
      selection={chosen}
      onSelectionChange={choose}
      label="What changed"
      locale="en-US"
    />
  </div>
</Stack>
