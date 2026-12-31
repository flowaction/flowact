<!-- Language, time zone, and the first day of the week, with a line that shows the result. -->
<script lang="ts">
  import {
    Calendar,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Column,
    Columns,
    Combobox,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    RadioGroup,
    Stack,
  } from '@flowact/ui-svelte';

  const LANGUAGES = [
    { value: 'en-US', label: 'English (US)' },
    { value: 'en-GB', label: 'English (UK)' },
    { value: 'pt-PT', label: 'Portuguese' },
    { value: 'de-DE', label: 'German' },
    { value: 'ja-JP', label: 'Japanese' },
  ];
  const ZONES = [
    'Europe/Lisbon',
    'Europe/Berlin',
    'America/New_York',
    'Asia/Tokyo',
  ].map((value) => ({ value, label: value.split('/')[1]!.replace('_', ' ') }));
  const DAYS = [
    { value: '1', label: 'Monday' },
    { value: '0', label: 'Sunday' },
  ];
  const AT = Date.UTC(2027, 0, 19, 13, 30);

  let language = $state<string | null>('en-GB');
  let zone = $state<string | null>('Europe/Lisbon');
  let first = $state('1');
  const locale = $derived(language ?? 'en-GB');
  const lines = $derived([
    [
      'Date',
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'full',
        timeZone: zone ?? 'UTC',
      }).format(AT),
    ],
    [
      'Time',
      new Intl.DateTimeFormat(locale, {
        timeStyle: 'short',
        timeZone: zone ?? 'UTC',
      }).format(AT),
    ],
    [
      'Number',
      new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(12600.5),
    ],
    [
      'Money',
      new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(
        12600.5
      ),
    ],
  ]);
</script>

<Columns columns={{ base: 1, md: 2 }} gap={5}>
  <Column>
    <Stack gap={4}>
      <Field label="Language">
        <Combobox
          items={LANGUAGES}
          value={language}
          onChange={(next) => {
            language = next;
          }}
        />
      </Field>
      <Field label="Time zone" description="The hours of the plan follow it">
        <Combobox
          items={ZONES}
          value={zone}
          onChange={(next) => {
            zone = next;
          }}
        />
      </Field>
      <RadioGroup
        label="The week starts on"
        items={DAYS}
        value={first}
        onChange={(next: string) => {
          first = next;
        }}
        orientation="horizontal"
      />
    </Stack>
  </Column>
  <Column>
    <Card>
      <CardHeader><CardTitle as="h3">So it looks</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={4}>
          <DataList divided size="sm">
            {#each lines as [label, text] (label)}
              <DataListItem>
                <DataListLabel>{label}</DataListLabel>
                <DataListValue>{text}</DataListValue>
              </DataListItem>
            {/each}
          </DataList>
          {#key `${locale} ${first}`}
            <Calendar
              aria-label="A month"
              {locale}
              weekStart={Number(first)}
              defaultValue="2027-01-19"
            />
          {/key}
        </Stack>
      </CardContent>
    </Card>
  </Column>
</Columns>
