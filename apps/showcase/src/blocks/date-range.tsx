/** The days people ask for most, one press away, and a calendar for the rest. */
import { DatePicker, Field, Stack, Text, type DateRange } from '@flowact/ui-react';
import { useState } from 'react';

const TODAY = Date.UTC(2027, 0, 20);
const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const back = (days: number): DateRange => ({ start: iso(TODAY - (days - 1) * DAY), end: iso(TODAY) });
const PRESETS = [{ label: 'Today', value: back(1) }, { label: 'Last 7 days', value: back(7) }, { label: 'Last 30 days', value: back(30) }, { label: 'This month', value: { start: '2027-01-01', end: '2027-01-31' } }, { label: 'Last year', value: { start: '2026-01-01', end: '2026-12-31' } }];

export default function DateRangePresets() {
  const [range, setRange] = useState<DateRange | null>(back(7));
  const days = range?.start && range.end ? (Date.parse(range.end) - Date.parse(range.start)) / DAY + 1 : 0;
  return <Stack gap={2} style={{ maxInlineSize: 420, marginInline: 'auto' }}><Field label="Days of the report"><DatePicker range presets={PRESETS} value={range} onChange={setRange} /></Field><Text tone="muted" size="sm" role="status">{days ? `${days} ${days === 1 ? 'day' : 'days'}` : 'Choose the first and the last day'}</Text></Stack>;
}
