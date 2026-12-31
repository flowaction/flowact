<!-- Steps through the weeks, jumps to a day, and comes back to today. -->
<script lang="ts">
  import { Scheduler } from '@flowact/svelte';
  import {
    Button,
    ButtonGroup,
    DatePicker,
    Heading,
    IconButton,
    Stack,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import type { EventWriter } from '@flowact/scheduler';
  import { at, isTask, makePlan, type Task, times, titleOf, wall } from './plan.ts';

  const TODAY = '2027-01-19';
  const DAY = 86_400_000;
  const VIEWS = ['week', 'month'] as const;
  const NAMES = [
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
  ];
  const now = () => wall(at(1, 19, 10));
  const writer: EventWriter<Task> = {
    newId: () => crypto.randomUUID(),
    write: (task, { title }) => (title ? { ...task, name: title } : task),
  };
  const text = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const { store } = makePlan();
  let day = $state.raw(TODAY);
  let view = $state<(typeof VIEWS)[number]>('month');
  const step = (by: number) => {
    const next = new Date(`${day}T00:00Z`);
    if (view === 'week') next.setUTCDate(next.getUTCDate() + by * 7);
    else next.setUTCMonth(next.getUTCMonth() + by, 1);
    day = next.toISOString().slice(0, 10);
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Stack direction="row" gap={2} align="center">
      <ButtonGroup aria-label="Step">
        <IconButton
          variant="outline"
          label={`Previous ${view}`}
          onPress={() => step(-1)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </IconButton>
        <Button
          onPress={() => {
            day = TODAY;
          }}
        >
          Today
        </Button>
        <IconButton variant="outline" label={`Next ${view}`} onPress={() => step(1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </IconButton>
      </ButtonGroup>
      <Heading as="h3" size={3} aria-live="polite">
        {text.format(Date.parse(day))}
      </Heading>
    </Stack>
    <Stack direction="row" gap={2} align="center">
      <DatePicker
        aria-label="Go to a day"
        value={day}
        clearable={false}
        onChange={(next) => {
          if (next) day = next;
        }}
      />
      <ToggleGroup
        label="Length"
        items={NAMES}
        value={[view]}
        onChange={([next]) => {
          if (next) view = next as typeof view;
        }}
        variant="segmented"
        emptiable={false}
      />
    </Stack>
  </Stack>
  <div style="height: 420px">
    <Scheduler
      {store}
      fields={times}
      {writer}
      title={titleOf}
      filter={isTask}
      views={VIEWS}
      {view}
      date={(Math.floor(Date.parse(day) / DAY) * DAY) as never}
      toolbar={false}
      {now}
      zone="UTC"
      locale="en-US"
      label="Work of the month"
    />
  </div>
</Stack>
