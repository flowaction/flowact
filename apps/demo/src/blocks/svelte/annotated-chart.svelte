<!-- A line with the days that explain it. Add a note of your own. -->
<script lang="ts">
  import { line, plotTooltip, referenceLine } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Button,
    Field,
    Form,
    Input,
    NativeSelect,
    Stack,
    Tag,
  } from '@flowact/ui-svelte';

  interface Day {
    readonly day: string;
    readonly people: number;
  }
  const DAYS: readonly Day[] = [
    310, 324, 318, 340, 335, 520, 610, 480, 402, 390, 260, 255, 388, 396,
  ].map((people, i) => ({ day: `Jan ${i + 5}`, people }));
  const X = [{ field: 'day' as const }];
  const Y = [{ min: 0, max: 800, size: 44 }];
  const SERIES = [
    line<Day>({ value: 'people', label: 'Visitors', marks: false, area: true }),
  ];
  /** Notes of days close together stand at different heights. */
  const PLACES = ['start', 'end', 'middle'] as const;
  const tooltip = plotTooltip({ trigger: 'axis' });

  let notes = $state.raw([
    { day: 'Jan 10', text: 'In the news' },
    { day: 'Jan 15', text: 'Server down' },
  ]);
  let day = $state('Jan 17');
  const references = $derived(
    notes.map((one, i) =>
      referenceLine({
        x: one.day,
        label: one.text,
        labelAt: PLACES[i % 3]!,
        dash: [4, 3],
      })
    )
  );
</script>

<Stack gap={4}>
  <Plot
    dataset={DAYS}
    label="Visitors by day"
    x={X}
    y={Y}
    series={SERIES}
    {references}
    legend={false}
    {tooltip}
  />
  <Stack direction="row" gap={2} wrap>
    {#each notes as one (one.day)}
      <Tag
        label={`${one.day}: ${one.text}`}
        removable
        onRemove={() => {
          notes = notes.filter((each) => each !== one);
        }}
      />
    {/each}
  </Stack>
  <Form
    onSubmit={({ text }) => {
      notes = [...notes.filter((one) => one.day !== day), { day, text: String(text) }];
    }}
  >
    <Stack direction="row" gap={2} align="end" wrap>
      <div style="inline-size: 120px">
        <Field label="Day">
          <NativeSelect
            items={DAYS.map((one) => ({ value: one.day, label: one.day }))}
            value={day}
            onChange={(next: string) => {
              day = next;
            }}
          />
        </Field>
      </div>
      <div style="flex: 1 1 160px">
        <Field label="What happened" name="text" required>
          <Input maxlength={24} />
        </Field>
      </div>
      <Button type="submit">Add the note</Button>
    </Stack>
  </Form>
</Stack>
