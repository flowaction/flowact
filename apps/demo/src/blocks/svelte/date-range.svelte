<!-- The days people ask for most, one press away, and a calendar for the rest. -->
<script lang="ts">
  import { DatePicker, type DateRange, Field, Stack, Text } from '@flowact/ui-svelte';

  const TODAY = Date.UTC(2027, 0, 20);
  const DAY = 86_400_000;
  const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
  const back = (days: number): DateRange => ({
    start: iso(TODAY - (days - 1) * DAY),
    end: iso(TODAY),
  });
  const PRESETS = [
    { label: 'Today', value: back(1) },
    { label: 'Last 7 days', value: back(7) },
    { label: 'Last 30 days', value: back(30) },
    { label: 'This month', value: { start: '2027-01-01', end: '2027-01-31' } },
    { label: 'Last year', value: { start: '2026-01-01', end: '2026-12-31' } },
  ];

  let range = $state.raw<DateRange | null>(back(7));
  const days = $derived(
    range?.start && range.end
      ? (Date.parse(range.end) - Date.parse(range.start)) / DAY + 1
      : 0
  );
</script>

<Stack gap={2} style="max-inline-size: 420px; margin-inline: auto">
  <Field label="Days of the report">
    <DatePicker
      range
      presets={PRESETS}
      value={range}
      onChange={(next) => {
        range = next;
      }}
    />
  </Field>
  <Text tone="muted" size="sm" role="status">
    {days
      ? `${days} ${days === 1 ? 'day' : 'days'}`
      : 'Choose the first and the last day'}
  </Text>
</Stack>
