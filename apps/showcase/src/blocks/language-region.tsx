/** Language, time zone, and the first day of the week, with a line that shows the result. */
import { Calendar, Card, CardContent, CardHeader, CardTitle, Column, Columns, Combobox, DataList, DataListItem, DataListLabel, DataListValue, Field, RadioGroup, Stack } from '@flowact/ui-react';
import { useState } from 'react';

const LANGUAGES = [{ value: 'en-US', label: 'English (US)' }, { value: 'en-GB', label: 'English (UK)' }, { value: 'pt-PT', label: 'Portuguese' }, { value: 'de-DE', label: 'German' }, { value: 'ja-JP', label: 'Japanese' }];
const ZONES = ['Europe/Lisbon', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo'].map((value) => ({ value, label: value.split('/')[1]!.replace('_', ' ') }));
const DAYS = [{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }];
const AT = Date.UTC(2027, 0, 19, 13, 30);

export default function LanguageRegion() {
  const [language, setLanguage] = useState<string | null>('en-GB');
  const [zone, setZone] = useState<string | null>('Europe/Lisbon');
  const [first, setFirst] = useState('1');
  const locale = language ?? 'en-GB';
  const lines = [['Date', new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: zone ?? 'UTC' }).format(AT)], ['Time', new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: zone ?? 'UTC' }).format(AT)], ['Number', new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(12600.5)], ['Money', new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(12600.5)]];
  return (
    <Columns columns={{ base: 1, md: 2 }} gap={5}>
      <Column><Stack gap={4}><Field label="Language"><Combobox items={LANGUAGES} value={language} onChange={setLanguage} /></Field><Field label="Time zone" description="The hours of the plan follow it"><Combobox items={ZONES} value={zone} onChange={setZone} /></Field><RadioGroup label="The week starts on" items={DAYS} value={first} onChange={setFirst} orientation="horizontal" /></Stack></Column>
      <Column><Card><CardHeader><CardTitle as="h3">So it looks</CardTitle></CardHeader><CardContent><Stack gap={4}><DataList divided size="sm">{lines.map(([label, text]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{text}</DataListValue></DataListItem>)}</DataList><Calendar key={`${locale} ${first}`} aria-label="A month" locale={locale} weekStart={Number(first)} defaultValue="2027-01-19" /></Stack></CardContent></Card></Column>
    </Columns>
  );
}
