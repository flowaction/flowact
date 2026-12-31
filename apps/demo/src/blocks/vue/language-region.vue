<!-- Language, time zone, and the first day of the week, with a line that shows the result. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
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
} from '@flowact/ui-vue';

const LANGUAGES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'pt-PT', label: 'Portuguese' },
  { value: 'de-DE', label: 'German' },
  { value: 'ja-JP', label: 'Japanese' },
];
const ZONES = ['Europe/Lisbon', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo'].map(
  (value) => ({ value, label: value.split('/')[1]!.replace('_', ' ') })
);
const DAYS = [
  { value: '1', label: 'Monday' },
  { value: '0', label: 'Sunday' },
];
const AT = Date.UTC(2027, 0, 19, 13, 30);

const language = ref<string | null>('en-GB');
const zone = ref<string | null>('Europe/Lisbon');
const first = ref('1');
const locale = computed(() => language.value ?? 'en-GB');
const lines = computed(() => [
  [
    'Date',
    new Intl.DateTimeFormat(locale.value, {
      dateStyle: 'full',
      timeZone: zone.value ?? 'UTC',
    }).format(AT),
  ],
  [
    'Time',
    new Intl.DateTimeFormat(locale.value, {
      timeStyle: 'short',
      timeZone: zone.value ?? 'UTC',
    }).format(AT),
  ],
  [
    'Number',
    new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2 }).format(12600.5),
  ],
  [
    'Money',
    new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'EUR' }).format(
      12600.5
    ),
  ],
]);
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Stack :gap="4">
        <Field label="Language">
          <Combobox :items="LANGUAGES" v-model="language" />
        </Field>
        <Field label="Time zone" description="The hours of the plan follow it">
          <Combobox :items="ZONES" v-model="zone" />
        </Field>
        <RadioGroup
          label="The week starts on"
          :items="DAYS"
          v-model="first"
          orientation="horizontal"
        />
      </Stack>
    </Column>
    <Column>
      <Card>
        <CardHeader><CardTitle as="h3">So it looks</CardTitle></CardHeader>
        <CardContent>
          <Stack :gap="4">
            <DataList divided size="sm">
              <DataListItem v-for="[label, text] in lines" :key="label">
                <DataListLabel>{{ label }}</DataListLabel>
                <DataListValue>{{ text }}</DataListValue>
              </DataListItem>
            </DataList>
            <Calendar
              aria-label="A month"
              :locale="locale"
              :week-start="Number(first)"
              default-value="2027-01-19"
              :key="`${locale} ${first}`"
            />
          </Stack>
        </CardContent>
      </Card>
    </Column>
  </Columns>
</template>
