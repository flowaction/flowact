<!-- Write now, send later: a time that suits the other side, and a way to stop it. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  DateTimePicker,
  Field,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-vue';

const TIMES = [
  { value: '2027-01-20T08:00', label: 'Tomorrow, 08:00' },
  { value: '2027-01-20T13:00', label: 'Tomorrow, 13:00' },
  { value: '2027-01-25T08:00', label: 'Monday, 08:00' },
];
const AHEAD = 9;
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});
const there = (at: string) => text.format(Date.parse(`${at}:00Z`) + AHEAD * 3_600_000);

const words = ref('The glass is on its way. Can you be at the gate?');
const at = ref<string | null>('2027-01-20T08:00');
const waits = ref(false);
const hour = computed(() =>
  at.value ? (Number(at.value.slice(11, 13)) + AHEAD) % 24 : 12
);
const asleep = computed(() => hour.value < 7 || hour.value >= 22);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 520px; margin-inline: auto">
    <Field label="To Kenji, in Osaka">
      <Textarea :rows="3" :read-only="waits" v-model="words" />
    </Field>
    <Alert v-if="waits && at" tone="info" live="polite">
      <AlertTitle>It waits</AlertTitle>
      <AlertDescription>Kenji gets it on {{ there(at) }}, in Osaka.</AlertDescription>
      <AlertActions>
        <Button size="sm" @press="waits = false">Stop it</Button>
      </AlertActions>
    </Alert>
    <template v-else>
      <Stack direction="row" :gap="2" wrap>
        <Button
          v-for="{ value, label } in TIMES"
          :key="value"
          size="sm"
          :aria-pressed="at === value"
          :variant="at === value ? 'secondary' : 'outline'"
          @press="at = value"
        >
          {{ label }}
        </Button>
      </Stack>
      <Field label="Or at">
        <DateTimePicker :clearable="false" min="2027-01-19T12:00" v-model="at" />
      </Field>
      <Text size="sm" :tone="asleep ? 'danger' : 'muted'">
        {{
          at
            ? `${there(at)} in Osaka${asleep ? '. Most people sleep then.' : ''}`
            : 'Choose a time'
        }}
      </Text>
      <Stack direction="row" :gap="2" justify="end">
        <Button :disabled="!words.trim()" @press="toast.success('Sent')">
          Send now
        </Button>
        <Button
          variant="primary"
          :disabled="!at || !words.trim()"
          @press="waits = true"
        >
          Send later
        </Button>
      </Stack>
    </template>
  </Stack>
</template>
