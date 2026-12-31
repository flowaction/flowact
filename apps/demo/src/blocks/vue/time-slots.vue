<!-- A day on the calendar, then a time that is free, then your name. Days without a free time cannot be chosen. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Calendar,
  Column,
  Columns,
  Field,
  Form,
  Heading,
  Input,
  Stack,
  Text,
} from '@flowact/ui-vue';

const TIMES = ['09:00', '09:45', '10:30', '11:15', '13:00', '13:45', '14:30', '15:15'];
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const full = (day: string) =>
  new Date(day).getUTCDay() % 6 === 0 || Number(day.slice(-2)) % 9 === 0;
const freeOn = (day: string) =>
  TIMES.filter((_, i) => (i * 5 + Number(day.slice(-2))) % 3 !== 0);

const day = ref('2027-01-20');
const time = ref<string>();
const booked = ref<string>();
</script>

<template>
  <Alert
    v-if="booked"
    tone="success"
    style="max-inline-size: 520px; margin-inline: auto"
  >
    <AlertTitle>See you on {{ text.format(Date.parse(day)) }} at {{ time }}</AlertTitle>
    <AlertDescription>
      <Stack :gap="2">
        <span>A message goes to {{ booked }}.</span>
        <Stack direction="row">
          <Button
            size="sm"
            @press="
              booked = undefined;
              time = undefined;
            "
          >
            Choose another time
          </Button>
        </Stack>
      </Stack>
    </AlertDescription>
  </Alert>
  <Columns
    v-else
    :columns="{ base: 1, md: 2 }"
    :gap="6"
    style="max-inline-size: 720px; margin-inline: auto"
  >
    <Column>
      <Calendar
        aria-label="Day"
        min="2027-01-19"
        max="2027-02-28"
        :is-date-disabled="full"
        :model-value="day"
        @update:model-value="
          (next) => {
            if (next) {
              day = next;
              time = undefined;
            }
          }
        "
      />
    </Column>
    <Column>
      <Stack :gap="4">
        <Heading as="h3" :size="4">{{ text.format(Date.parse(day)) }}</Heading>
        <Stack role="group" aria-label="Time" direction="row" :gap="2" wrap>
          <Button
            v-for="one in freeOn(day)"
            :key="one"
            :variant="one === time ? 'primary' : 'outline'"
            :aria-pressed="one === time"
            @press="time = one"
          >
            {{ one }}
          </Button>
        </Stack>
        <Form
          v-if="time"
          @submit="
            ({ mail }) => {
              booked = String(mail);
            }
          "
        >
          <Stack :gap="3">
            <Field label="Your email" name="mail" required>
              <Input type="email" autocomplete="email" />
            </Field>
            <Button type="submit" variant="primary">Book {{ time }}</Button>
          </Stack>
        </Form>
        <Text v-else tone="muted">A visit takes 45 minutes.</Text>
      </Stack>
    </Column>
  </Columns>
</template>
