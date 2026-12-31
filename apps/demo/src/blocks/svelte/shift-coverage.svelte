<!-- How many people each day needs, how many it has, and who could fill the gap. -->
<script lang="ts">
  import { bar, line, plotTooltip } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Avatar,
    Badge,
    Button,
    Column,
    Columns,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const NEED = { Mon: 4, Tue: 4, Wed: 5, Thu: 5, Fri: 6, Sat: 7, Sun: 5 };
  type Day = keyof typeof NEED;
  const DAYS = Object.keys(NEED) as Day[];
  const FIRST: Readonly<Record<Day, readonly string[]>> = {
    Mon: ['Ana', 'Ben', 'Chloe', 'Dai'],
    Tue: ['Ana', 'Ben', 'Eva', 'Finn'],
    Wed: ['Ben', 'Chloe', 'Dai', 'Eva', 'Finn'],
    Thu: ['Ana', 'Chloe', 'Dai', 'Gus'],
    Fri: ['Ana', 'Ben', 'Dai', 'Eva', 'Finn', 'Gus'],
    Sat: ['Ben', 'Chloe', 'Eva', 'Finn', 'Gus'],
    Sun: ['Ana', 'Chloe', 'Dai', 'Gus'],
  };
  const ALL = ['Ana', 'Ben', 'Chloe', 'Dai', 'Eva', 'Finn', 'Gus', 'Hugo'];
  interface Row {
    readonly day: string;
    readonly have: number;
    readonly need: number;
  }
  const series = [
    bar<Row>({ value: 'have', label: 'Planned', radius: 3 }),
    line<Row>({
      value: 'need',
      label: 'Needed',
      curve: 'step',
      color: 'var(--fs-danger)',
    }),
  ];
  const X = [{ field: 'day' as const }];
  const Y = [{ min: 0, label: 'People' }];
  const tooltip = plotTooltip({ trigger: 'axis' });

  let plan = $state.raw(FIRST);
  const rows = $derived(
    DAYS.map((day): Row => ({ day, have: plan[day].length, need: NEED[day] }))
  );
  const gaps = $derived(DAYS.filter((day) => plan[day].length < NEED[day]));
  const shifts = (who: string) => DAYS.filter((day) => plan[day].includes(who)).length;
</script>

<Columns columns={{ base: 1, md: 5 }} gap={5}>
  <Column span={{ base: 1, md: 3 }}>
    <Plot
      dataset={rows}
      label="People planned and needed"
      x={X}
      y={Y}
      {series}
      {tooltip}
    />
  </Column>
  <Column span={{ base: 1, md: 2 }}>
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center">
        <Heading as="h3" size={4}>Gaps</Heading>
        <Badge tone={gaps.length ? 'danger' : 'success'} role="status">
          {gaps.length
            ? `${gaps.reduce((sum, day) => sum + NEED[day] - plan[day].length, 0)} shifts are open`
            : 'Every day is full'}
        </Badge>
      </Stack>
      {#if gaps.length}
        <ItemList divided>
          {#each gaps as day (day)}
            {@const who = ALL.filter((one) => !plan[day].includes(one)).sort(
              (a, b) => shifts(a) - shifts(b)
            )[0]!}
            <li>
              <Item size="sm">
                <ItemMedia><Avatar name={who} size="sm" decorative /></ItemMedia>
                <ItemContent>
                  <ItemTitle>{day}, {who}</ItemTitle>
                  <ItemDescription>{shifts(who)} shifts so far</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    size="sm"
                    onPress={() => {
                      plan = { ...plan, [day]: [...plan[day], who] };
                    }}
                    aria-label={`Plan ${who} on ${day}`}
                  >
                    Plan
                  </Button>
                </ItemActions>
              </Item>
            </li>
          {/each}
        </ItemList>
      {:else}
        <Text tone="muted">Nobody has to be asked.</Text>
      {/if}
      {#if plan !== FIRST}
        <Stack direction="row">
          <Button
            variant="ghost"
            onPress={() => {
              plan = FIRST;
            }}
          >
            Start again
          </Button>
        </Stack>
      {/if}
    </Stack>
  </Column>
</Columns>
