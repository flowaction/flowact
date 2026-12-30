/**
 * A week of shifts: people as rows and days as columns, the hours of every person and role as a pivot, and the people
 * planned against the people needed as a chart. All three read one store, so a shift given to somebody changes the
 * hours, the chart and the counts at the top in one step.
 */
import { gridPivot } from '@flowact/grid';
import { Grid, Plot, Scheduler } from '@flowact/react';
import {
  AlertDialog, Avatar, Badge, Button, Field, FieldGroup, Heading, NumberInput, Popover, Resizable, ResizableHandle, ResizablePanel, Stack, Stat, StatLabel, StatUnit, StatValue, Text, toast, ToggleGroup,
} from '@flowact/ui-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AXES, chartRows, COLUMNS, dayName, DAYS, FIELDS, GROUPS, HOURS_TEXT, MONDAY, NEEDED, now, PICK, PIVOT, REST, roleName, ROWS, SERIES, store, summary, TEXT, tightText, title, VIEWS, withNeeded, WORKED, WRITER, type DayRow, type Shift,
} from './roster-data.ts';

export function Roster() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const [role, setRole] = useState('');
  const [needed, setNeeded] = useState(NEEDED);
  const [published, setPublished] = useState<number | null>(null);

  const { open, short, tight, hours, warnings } = summary(needed);
  // Read from the records of this version of the store.
  const days = useMemo(() => chartRows(needed, role), [version, role, needed]);

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack direction="row" gap={3} align="center">
          <Heading as="h1" size={1}>Roster</Heading>
          {published === null ? <Badge>Draft</Badge> : published === version ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Changed since it was published</Badge>}
        </Stack>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="roster-open">{open}</StatValue></Stat>
          <Stat><StatLabel>People missing</StatLabel><StatValue id="roster-short">{short}</StatValue></Stat>
          <Stat><StatLabel>Rests too short</StatLabel><StatValue id="roster-tight">{tight.length}</StatValue></Stat>
          <Stat><StatLabel>Planned</StatLabel><StatValue id="roster-hours">{hours}<StatUnit>h</StatUnit></StatValue></Stat>
        </Stack>
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap>
        <Text>Drag a shift to another person or day. Double click one to change its hours.</Text>
        <span className="work-space" />
        {tight.length > 0 && (
          <Popover trigger={<Button id="roster-rests">{`${tight.length} short rests`}</Button>} title={`Rests under ${REST} hours`} closeButton>
            <Stack gap={3}>
              {tight.map((one) => (
                <Stack key={one.after.id} direction="row" gap={2} align="center">
                  <Avatar name={one.person.name} size="sm" />
                  <Text size="sm">{tightText(one)}</Text>
                </Stack>
              ))}
            </Stack>
          </Popover>
        )}
        <Button disabled={!store.canUndo} onClick={() => void store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onClick={() => void store.redo()}>Redo</Button>
        <AlertDialog
          title="Publish this week?"
          description={warnings || 'Every shift has somebody and nobody is missing.'}
          messages={{ confirm: warnings ? 'Publish anyway' : 'Publish' }}
          onConfirm={() => { setPublished(store.version); toast.success('Roster published'); }}
          trigger={<Button variant="primary" disabled={published === version}>Publish</Button>}
        />
      </Stack>
      <div className="screen-fill roster-body">
        <Resizable orientation="vertical">
          <ResizablePanel defaultSize={60} minSize={25}>
            <Scheduler<Shift> store={store} fields={FIELDS} writer={WRITER} title={title} resources={ROWS} groups={GROUPS} views={VIEWS} view="resource-week" date={MONDAY} now={now} weekStart="MO" zone="UTC" locale="en-US" hourCycle="h23" label="Shifts by person" messages={TEXT} />
          </ResizablePanel>
          <ResizableHandle label="Height of the hours" grip />
          <ResizablePanel defaultSize={40} minSize={15}>
            <div className="roster-under">
              <Grid<Shift> source={store} columns={COLUMNS} query={WORKED} pivot={PIVOT} pivotEngine={gridPivot} rowHeight={30} messages={HOURS_TEXT} zone="UTC" locale="en-US" label="Hours by role and person" />
              <div className="roster-chart">
                <Stack direction="row" gap={2} align="center" justify="between" wrap>
                  <ToggleGroup label="Role" items={PICK} value={[role]} onChange={([next]) => next !== undefined && setRole(next)} variant="segmented" size="sm" emptiable={false} />
                  {role && (
                    <Popover trigger={<Button size="sm">People needed</Button>} title={`${roleName(role)}, people needed`} closeButton>
                      <FieldGroup>
                        {DAYS.map((d, day) => (
                          <Field key={d} label={dayName(d)}>
                            <NumberInput min={0} max={20} value={needed[role]![day]!} onChange={(n) => n !== null && setNeeded((old) => withNeeded(old, role, day, n))} />
                          </Field>
                        ))}
                      </FieldGroup>
                    </Popover>
                  )}
                </Stack>
                <Plot<DayRow> dataset={days} series={SERIES} {...AXES} label="People planned and needed by day" locale="en-US" />
              </div>
            </div>
          </ResizablePanel>
        </Resizable>
      </div>
    </>
  );
}
