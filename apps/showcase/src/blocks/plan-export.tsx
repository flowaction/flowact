/** What goes on paper: which dates, which size, and how many pages that makes. */
import { Button, DatePicker, type DateRange, Dialog, Field, RadioGroup, Stack, Switch, Text, toast, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const FORMATS = [{ value: 'pdf', label: 'PDF', description: 'To print or to send' }, { value: 'xlsx', label: 'Excel', description: 'Rows and dates to work on' }];
const SIZES = [{ value: 'a4', label: 'A4' }, { value: 'a3', label: 'A3' }];
const WEEKS = { a4: 4, a3: 8 };
const days = (range: DateRange | null) => (range?.start && range.end ? (Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 + 1 : 0);

export default function PlanExport() {
  const [format, setFormat] = useState('pdf');
  const [size, setSize] = useState('a4');
  const [range, setRange] = useState<DateRange | null>({ start: '2027-01-11', end: '2027-03-14' });
  const [links, setLinks] = useState(true);
  const [open, setOpen] = useState(false);
  const weeks = Math.ceil(days(range) / 7);
  const pages = Math.max(1, Math.ceil(weeks / WEEKS[size as 'a4']));
  const what = format === 'pdf' ? `${pages} ${pages === 1 ? 'page' : 'pages'} of ${size.toUpperCase()}` : 'One sheet, 9 tasks';
  return (
    <Stack align="center">
      <Dialog title="Export the plan" open={open} onOpenChange={setOpen} trigger={<Button variant="primary">Export the plan</Button>}>
        <Stack gap={4}>
          <RadioGroup label="Format" items={FORMATS} value={format} onChange={setFormat} variant="card" />
          <Field label="Dates"><DatePicker range value={range} onChange={setRange} /></Field>
          {format === 'pdf' && <Stack direction="row" gap={4} align="center" wrap><ToggleGroup label="Paper" items={SIZES} value={[size]} onChange={([next]) => next && setSize(next)} variant="segmented" emptiable={false} /><Switch label="Draw the links" checked={links} onChange={setLinks} /></Stack>}
          <Stack direction="row" gap={3} align="center" justify="between" wrap><Text role="status" tone="muted">{weeks ? `${weeks} weeks. ${what}` : 'Choose the dates'}</Text><Button variant="primary" disabled={!weeks} onPress={() => (setOpen(false), toast.success(`Made: ${what}`))}>Make the file</Button></Stack>
        </Stack>
      </Dialog>
    </Stack>
  );
}
