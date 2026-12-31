/** Hours of each person in each week. A cell that is too full opens to what fills it. */
import { Badge, Button, Popover, Stack, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useState } from 'react';

const WEEKS = ['Jan 18', 'Jan 25', 'Feb 1', 'Feb 8', 'Feb 15'];
interface Work { readonly what: string; readonly hours: number }
const PEOPLE: readonly { readonly name: string; readonly weeks: readonly (readonly Work[])[] }[] = [
  { name: 'Hana Seo', weeks: [[{ what: 'Site walk', hours: 8 }, { what: 'Permits', hours: 12 }], [{ what: 'Permits', hours: 16 }], [{ what: 'Final check', hours: 24 }], [], [{ what: 'Hand over', hours: 10 }]] },
  { name: 'Ola Berg', weeks: [[{ what: 'Old frames', hours: 40 }], [{ what: 'New frames', hours: 32 }, { what: 'Repair at Pier 3', hours: 16 }], [{ what: 'Doors', hours: 30 }], [{ what: 'Doors', hours: 20 }], []] },
  { name: 'Kenji Arai', weeks: [[{ what: 'Order the glass', hours: 12 }], [{ what: 'Install the glass', hours: 40 }, { what: 'Repair at Pier 3', hours: 12 }], [{ what: 'Install the glass', hours: 36 }], [{ what: 'West side', hours: 28 }], [{ what: 'West side', hours: 40 }]] },
  { name: 'Ruth Okafor', weeks: [[], [{ what: 'Heating', hours: 32 }], [{ what: 'Heating', hours: 18 }], [{ what: 'Pump', hours: 24 }], []] },
];
const FULL = 40;
const sum = (work: readonly Work[]) => work.reduce((all, one) => all + one.hours, 0);

export default function LoadGrid() {
  const [free, setFree] = useState(false);
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text size="sm" tone="muted">Hours, of {FULL} in a week. Press one to see the work.</Text><Switch label="Show what is free" checked={free} onChange={setFree} /></Stack>
      <TableScroll label="Load by week"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Person</TableHead>{WEEKS.map((week) => <TableHead key={week} align="center">{week}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{PEOPLE.map(({ name, weeks }) => <TableRow key={name}><TableCell>{name}</TableCell>{weeks.map((work, i) => {
          const hours = sum(work), over = hours > FULL;
          return (
            <TableCell key={i} align="center" style={{ background: over ? 'color-mix(in oklab, var(--fs-danger) 18%, transparent)' : `color-mix(in oklab, var(--fs-primary) ${Math.round(hours * 0.7)}%, transparent)` }}>
              <Popover title={`${name}, week of ${WEEKS[i]}`} trigger={<Button size="sm" variant="ghost" aria-label={`${free ? FULL - hours : hours}, ${name}, week of ${WEEKS[i]}`}>{free ? FULL - hours : hours}</Button>}>
                <Stack gap={2} style={{ inlineSize: 240 }}>{work.length ? work.map(({ what, hours: each }) => <Stack key={what} direction="row" justify="between" gap={3}><Text>{what}</Text><Text tone="muted">{each} hours</Text></Stack>) : <Text tone="muted">Nothing yet.</Text>}{over && <Badge tone="danger">{hours - FULL} hours too many</Badge>}</Stack>
              </Popover>
            </TableCell>
          );
        })}</TableRow>)}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
