<!-- What was planned and what came of it, for each team, with a bar that shows the goal. -->
<script lang="ts">
  import {
    Badge,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  const TEAMS = [
    { name: 'North', goal: 42_000, now: 45_300 },
    { name: 'South', goal: 38_000, now: 30_100 },
    { name: 'East', goal: 25_000, now: 24_200 },
    { name: 'West', goal: 18_000, now: 9400 },
  ];
  const MOST = 50_000;
  const tone = (share: number) =>
    share >= 1 ? 'success' : share >= 0.75 ? 'warning' : 'danger';

  let only = $state(false);
  const shown = $derived(
    TEAMS.filter(({ goal, now }) => !only || now < goal).sort(
      (a, b) => b.now / b.goal - a.now / a.goal
    )
  );
</script>

<Stack gap={3}>
  <Switch
    label="Only those below the goal"
    checked={only}
    onChange={(next: boolean) => {
      only = next;
    }}
  />
  <TableScroll label="Goals by team">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Team</TableHead>
          <TableHead align="end">Sales</TableHead>
          <TableHead style="inline-size: 40%; min-inline-size: 180px">
            Against the goal
          </TableHead>
          <TableHead align="end">Goal</TableHead>
          <TableHead align="end">Reached</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each shown as { name, goal, now } (name)}
          <TableRow>
            <TableCell>{name}</TableCell>
            <TableCell align="end">{euros(now)}</TableCell>
            <TableCell>
              <div
                role="img"
                aria-label={`${euros(now)} of ${euros(goal)}`}
                style="position: relative; block-size: 16px; border-radius: 3px; background: var(--fs-item-active-bg)"
              >
                <div
                  style="position: absolute; inset-block: 4px; inset-inline-start: 0; inline-size: {(now /
                    MOST) *
                    100}%; background: var(--fs-{now < goal ? 'primary' : 'success'})"
                ></div>
                <div
                  style="position: absolute; inset-block: 0; inset-inline-start: {(goal /
                    MOST) *
                    100}%; border-inline-start: 3px solid var(--fs-fg)"
                ></div>
              </div>
            </TableCell>
            <TableCell align="end">{euros(goal)}</TableCell>
            <TableCell align="end">
              <Badge size="sm" tone={tone(now / goal)}>
                {Math.round((now / goal) * 100)}%
              </Badge>
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
