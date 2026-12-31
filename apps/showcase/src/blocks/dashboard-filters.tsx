/** One row of filters that every card of the page follows. */
import { bar, pie, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Button, Card, CardContent, CardHeader, CardTitle, Columns, Select, Stack, Stat, StatLabel, StatValue, ToggleGroup } from '@flowact/ui-react';
import { useMemo, useState } from 'react';

const TEAMS = ['Design', 'Field', 'Office'];
const KINDS = ['Planned', 'Repair', 'Meeting'];
const WEEKS = ['Jan 4', 'Jan 11', 'Jan 18', 'Jan 25'];
const WORK = WEEKS.flatMap((week, w) => TEAMS.flatMap((team, t) => KINDS.map((kind, k) => ({ week, team, kind, hours: 12 + ((w * 11 + t * 17 + k * 23) % 40) }))));
const asItems = (list: readonly string[]) => list.map((value) => ({ value, label: value }));
const weekSeries = [bar<{ week: string; hours: number }>({ value: 'hours', label: 'Hours', radius: 3 })];
const kindSeries = [pie<{ kind: string; hours: number }>({ category: 'kind', value: 'hours', innerRadius: '60%', label: 'Hours' })];
const X = [{ field: 'week' as const }];
const tooltip = plotTooltip();

export default function DashboardFilters() {
  const [team, setTeam] = useState<string | null>(null);
  const [kinds, setKinds] = useState<readonly string[]>(KINDS);
  const work = useMemo(() => WORK.filter((one) => (!team || one.team === team) && kinds.includes(one.kind)), [team, kinds]);
  const weeks = useMemo(() => WEEKS.map((week) => ({ week, hours: work.filter((one) => one.week === week).reduce((sum, one) => sum + one.hours, 0) })), [work]);
  const parts = useMemo(() => kinds.map((kind) => ({ kind, hours: work.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.hours, 0) })), [work, kinds]);
  const total = weeks.reduce((sum, one) => sum + one.hours, 0);
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center" wrap>
        <Select aria-label="Team" items={asItems(TEAMS)} placeholder="Every team" clearable value={team} onChange={setTeam} />
        <ToggleGroup label="Kind of work" items={asItems(KINDS)} value={kinds} onChange={setKinds} multiple emptiable={false} variant="outline" />
        <Button variant="ghost" disabled={!team && kinds.length === KINDS.length} onPress={() => (setTeam(null), setKinds(KINDS))}>Reset</Button>
      </Stack>
      <Columns columns={{ base: 1, md: 3 }} gap={4}>
        <Card size="sm"><CardContent><Stat size="lg"><StatLabel>Hours</StatLabel><StatValue>{total}</StatValue></Stat><Stat><StatLabel>A week</StatLabel><StatValue>{Math.round(total / WEEKS.length)}</StatValue></Stat></CardContent></Card>
        <Card size="sm"><CardHeader><CardTitle as="h3">By week</CardTitle></CardHeader><CardContent style={{ '--fs-chart-height': '180px' } as React.CSSProperties}><Plot dataset={weeks} label="Hours by week" x={X} series={weekSeries} legend={false} tooltip={tooltip} /></CardContent></Card>
        <Card size="sm"><CardHeader><CardTitle as="h3">By kind</CardTitle></CardHeader><CardContent style={{ '--fs-chart-height': '180px' } as React.CSSProperties}><Plot dataset={parts} label="Hours by kind" series={kindSeries} tooltip={tooltip} /></CardContent></Card>
      </Columns>
    </Stack>
  );
}
