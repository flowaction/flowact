<!-- What goes on paper: which dates, which size, and how many pages that makes. -->
<script lang="ts">
  import {
    Button,
    DatePicker,
    type DateRange,
    Dialog,
    Field,
    RadioGroup,
    Stack,
    Switch,
    Text,
    toast,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const FORMATS = [
    { value: 'pdf', label: 'PDF', description: 'To print or to send' },
    { value: 'xlsx', label: 'Excel', description: 'Rows and dates to work on' },
  ];
  const SIZES = [
    { value: 'a4', label: 'A4' },
    { value: 'a3', label: 'A3' },
  ];
  const WEEKS = { a4: 4, a3: 8 };
  const days = (range: DateRange | null) =>
    range?.start && range.end
      ? (Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 + 1
      : 0;

  let format = $state('pdf');
  let size = $state('a4');
  let range = $state.raw<DateRange | null>({ start: '2027-01-11', end: '2027-03-14' });
  let links = $state(true);
  let open = $state(false);
  const weeks = $derived(Math.ceil(days(range) / 7));
  const pages = $derived(Math.max(1, Math.ceil(weeks / WEEKS[size as 'a4'])));
  const what = $derived(
    format === 'pdf'
      ? `${pages} ${pages === 1 ? 'page' : 'pages'} of ${size.toUpperCase()}`
      : 'One sheet, 9 tasks'
  );
</script>

<Stack align="center">
  <Dialog
    title="Export the plan"
    {open}
    onOpenChange={(next: boolean) => {
      open = next;
    }}
  >
    {#snippet trigger(props)}
      <Button variant="primary" {...props}>Export the plan</Button>
    {/snippet}
    <Stack gap={4}>
      <RadioGroup
        label="Format"
        items={FORMATS}
        value={format}
        onChange={(next: string) => {
          format = next;
        }}
        variant="card"
      />
      <Field label="Dates">
        <DatePicker
          range
          value={range}
          onChange={(next) => {
            range = next;
          }}
        />
      </Field>
      {#if format === 'pdf'}
        <Stack direction="row" gap={4} align="center" wrap>
          <ToggleGroup
            label="Paper"
            items={SIZES}
            value={[size]}
            onChange={([next]) => {
              if (next) size = next;
            }}
            variant="segmented"
            emptiable={false}
          />
          <Switch
            label="Draw the links"
            checked={links}
            onChange={(next: boolean) => {
              links = next;
            }}
          />
        </Stack>
      {/if}
      <Stack direction="row" gap={3} align="center" justify="between" wrap>
        <Text role="status" tone="muted">
          {weeks ? `${weeks} weeks. ${what}` : 'Choose the dates'}
        </Text>
        <Button
          variant="primary"
          disabled={!weeks}
          onPress={() => {
            const whatBefore = what;
            open = false;
            toast.success(`Made: ${whatBefore}`);
          }}
        >
          Make the file
        </Button>
      </Stack>
    </Stack>
  </Dialog>
</Stack>
