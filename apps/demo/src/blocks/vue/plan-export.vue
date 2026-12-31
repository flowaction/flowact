<!-- What goes on paper: which dates, which size, and how many pages that makes. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  DatePicker,
  type DateRange,
  Dialog,
  Field,
  RadioGroup,
  Stack,
  Switch,
  Text,
  toast,
  ToggleGroup,
} from '@flowact/ui-vue';

const FORMATS = [
  { value: 'pdf', label: 'PDF', description: 'To print or to send' },
  { value: 'xlsx', label: 'Excel', description: 'Rows and dates to work on' },
];
const SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'a3', label: 'A3' },
];
const WEEKS = { a4: 4, a3: 8 };
const days = (range: DateRange | null) =>
  range?.start && range.end
    ? (Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 + 1
    : 0;

const format = ref('pdf');
const size = ref('a4');
const range = shallowRef<DateRange | null>({ start: '2027-01-11', end: '2027-03-14' });
const links = ref(true);
const open = ref(false);
const weeks = computed(() => Math.ceil(days(range.value) / 7));
const pages = computed(() =>
  Math.max(1, Math.ceil(weeks.value / WEEKS[size.value as 'a4']))
);
const what = computed(() =>
  format.value === 'pdf'
    ? `${pages.value} ${pages.value === 1 ? 'page' : 'pages'} of ${size.value.toUpperCase()}`
    : 'One sheet, 9 tasks'
);
</script>

<template>
  <Stack align="center">
    <Dialog title="Export the plan" v-model:open="open">
      <template #trigger="props">
        <Button variant="primary" v-bind="props">Export the plan</Button>
      </template>
      <template #default>
        <Stack :gap="4">
          <RadioGroup label="Format" :items="FORMATS" v-model="format" variant="card" />
          <Field label="Dates"><DatePicker range v-model="range" /></Field>
          <Stack v-if="format === 'pdf'" direction="row" :gap="4" align="center" wrap>
            <ToggleGroup
              label="Paper"
              :items="SIZES"
              :model-value="[size]"
              @update:model-value="
                ([next]) => {
                  if (next) size = next;
                }
              "
              variant="segmented"
              :emptiable="false"
            />
            <Switch label="Draw the links" v-model="links" />
          </Stack>
          <Stack direction="row" :gap="3" align="center" justify="between" wrap>
            <Text role="status" tone="muted">
              {{ weeks ? `${weeks} weeks. ${what}` : 'Choose the dates' }}
            </Text>
            <Button
              variant="primary"
              :disabled="!weeks"
              @press="
                () => {
                  const whatBefore = what;
                  open = false;
                  toast.success(`Made: ${whatBefore}`);
                }
              "
            >
              Make the file
            </Button>
          </Stack>
        </Stack>
      </template>
    </Dialog>
  </Stack>
</template>
