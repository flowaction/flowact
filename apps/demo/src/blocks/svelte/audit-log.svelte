<!-- Who changed what and when, with the value before and after. Narrow it to a person or to some days. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    DatePicker,
    type DateRange,
    Empty,
    EmptyActions,
    EmptyTitle,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  } from '@flowact/ui-svelte';

  const LOG = [
    {
      at: '2027-01-19T16:20',
      who: 'Hana Seo',
      what: 'Role of Ola Berg',
      from: 'Member',
      to: 'Lead',
    },
    {
      at: '2027-01-19T11:04',
      who: 'Kenji Arai',
      what: 'Price of the glass',
      from: '12,900',
      to: '12,600',
    },
    {
      at: '2027-01-18T15:40',
      who: 'Hana Seo',
      what: 'Hand over',
      from: 'Jan 29',
      to: 'Feb 5',
    },
    {
      at: '2027-01-18T09:12',
      who: 'Ola Berg',
      what: 'Remove old frames',
      from: '40%',
      to: '60%',
    },
    {
      at: '2027-01-15T17:01',
      who: 'Kenji Arai',
      what: 'Order the glass',
      from: 'Open',
      to: 'Done',
    },
    {
      at: '2027-01-13T12:30',
      who: 'Hana Seo',
      what: 'Site survey',
      from: 'Open',
      to: 'Done',
    },
  ];
  const PEOPLE = [...new Set(LOG.map(({ who }) => who))].map((value) => ({
    value,
    label: value,
  }));
  const time = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  });

  let who = $state<string | null>(null);
  let days = $state<DateRange | null>(null);
  const found = $derived(
    LOG.filter(
      (one) =>
        (!who || one.who === who) &&
        (!days?.start || one.at.slice(0, 10) >= days.start) &&
        (!days?.end || one.at.slice(0, 10) <= days.end)
    )
  );
</script>

<Stack gap={3}>
  <Stack direction="row" gap={2} wrap>
    <Select
      aria-label="Person"
      items={PEOPLE}
      placeholder="Everyone"
      clearable
      value={who}
      onChange={(next) => {
        who = next;
      }}
    />
    <DatePicker
      range
      aria-label="Days"
      min="2027-01-01"
      max="2027-01-19"
      value={days}
      onChange={(next) => {
        days = next;
      }}
    />
  </Stack>
  {#if found.length}
    <TableScroll label="Changes">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What</TableHead>
            <TableHead>Before</TableHead>
            <TableHead>After</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each found as one (one.at)}
            <TableRow>
              <TableCell>
                <time datetime={one.at}>{time.format(Date.parse(`${one.at}Z`))}</time>
              </TableCell>
              <TableCell>
                <Stack direction="row" gap={2} align="center">
                  <Avatar name={one.who} size="xs" decorative />{one.who}
                </Stack>
              </TableCell>
              <TableCell>{one.what}</TableCell>
              <TableCell><del>{one.from}</del></TableCell>
              <TableCell><strong>{one.to}</strong></TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableScroll>
  {:else}
    <Empty style="margin-inline: auto">
      <EmptyTitle>Nobody changed anything then</EmptyTitle>
      <EmptyActions>
        <Button
          onPress={() => {
            who = null;
            days = null;
          }}
        >
          Show every change
        </Button>
      </EmptyActions>
    </Empty>
  {/if}
</Stack>
