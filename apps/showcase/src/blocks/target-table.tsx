/** What was planned and what came of it, for each team, with a bar that shows the goal. */
import { Badge, Stack, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll } from '@flowact/ui-react';
import { useState } from 'react';
import { euros } from './orders.ts';

const TEAMS = [{ name: 'North', goal: 42_000, now: 45_300 }, { name: 'South', goal: 38_000, now: 30_100 }, { name: 'East', goal: 25_000, now: 24_200 }, { name: 'West', goal: 18_000, now: 9400 }];
const MOST = 50_000;
const tone = (share: number) => (share >= 1 ? 'success' : share >= 0.75 ? 'warning' : 'danger');

export default function TargetTable() {
  const [only, setOnly] = useState(false);
  const shown = TEAMS.filter(({ goal, now }) => !only || now < goal).sort((a, b) => b.now / b.goal - a.now / a.goal);
  return (
    <Stack gap={3}>
      <Switch label="Only those below the goal" checked={only} onChange={setOnly} />
      <TableScroll label="Goals by team"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Team</TableHead><TableHead align="end">Sales</TableHead><TableHead style={{ inlineSize: '40%', minInlineSize: 180 }}>Against the goal</TableHead><TableHead align="end">Goal</TableHead><TableHead align="end">Reached</TableHead></TableRow></TableHeader>
        <TableBody>{shown.map(({ name, goal, now }) => <TableRow key={name}><TableCell>{name}</TableCell><TableCell align="end">{euros(now)}</TableCell><TableCell><div role="img" aria-label={`${euros(now)} of ${euros(goal)}`} style={{ position: 'relative', blockSize: 16, borderRadius: 3, background: 'var(--fs-item-active-bg)' }}><div style={{ position: 'absolute', insetBlock: 4, insetInlineStart: 0, inlineSize: `${(now / MOST) * 100}%`, background: `var(--fs-${now < goal ? 'primary' : 'success'})` }} /><div style={{ position: 'absolute', insetBlock: 0, insetInlineStart: `${(goal / MOST) * 100}%`, borderInlineStart: '3px solid var(--fs-fg)' }} /></div></TableCell><TableCell align="end">{euros(goal)}</TableCell><TableCell align="end"><Badge size="sm" tone={tone(now / goal)}>{Math.round((now / goal) * 100)}%</Badge></TableCell></TableRow>)}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
