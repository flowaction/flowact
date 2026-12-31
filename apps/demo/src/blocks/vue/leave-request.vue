<!-- Ask for days off, and see at once who else is away and how many days are left. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DatePicker,
  type DateRange,
  Field,
  FieldGroup,
  Form,
  Select,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-vue';

const LEFT = 12;
const DAY = 86_400_000;
const AWAY = [
  { who: 'Ola Berg', start: '2027-02-08', end: '2027-02-12' },
  { who: 'Ruth Okafor', start: '2027-02-11', end: '2027-02-19' },
];
const KINDS = [
  { value: 'holiday', label: 'Holiday' },
  { value: 'family', label: 'Family' },
  { value: 'other', label: 'Something else' },
];
const workdays = (range: DateRange | null) => {
  if (!range?.start || !range.end) return 0;
  let days = 0;
  for (let at = Date.parse(range.start); at <= Date.parse(range.end); at += DAY)
    if (new Date(at).getUTCDay() % 6) days++;
  return days;
};

const range = shallowRef<DateRange | null>({ start: '2027-02-10', end: '2027-02-12' });
const days = computed(() => workdays(range.value));
const also = computed(() =>
  AWAY.filter(
    (one) =>
      range.value?.start &&
      range.value.end &&
      one.start <= range.value.end &&
      one.end >= range.value.start
  )
);
</script>

<template>
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Ask for days off</CardTitle></CardHeader>
    <CardContent>
      <Form
        @submit="() => void toast.success(`Hana has your request for ${days} days`)"
      >
        <FieldGroup>
          <Field label="Days" name="days" required>
            <DatePicker range min="2027-01-20" v-model="range" />
          </Field>
          <Text size="sm" tone="muted" role="status">
            {{
              days
                ? `${days} working days. ${LEFT - days} of ${LEFT} are left after that.`
                : 'Choose the first and the last day.'
            }}
          </Text>
          <Alert v-if="also.length > 0" tone="warning">
            <AlertTitle>
              {{
                also.length === 1 ? 'One other person is' : `${also.length} others are`
              }}
              away then
            </AlertTitle>
            <AlertDescription>
              <Stack direction="row" :gap="3" wrap>
                <Stack
                  v-for="{ who } in also"
                  :key="who"
                  direction="row"
                  :gap="1"
                  align="center"
                >
                  <Avatar :name="who" size="xs" decorative />
                  {{ who }}
                </Stack>
              </Stack>
            </AlertDescription>
          </Alert>
          <Field label="Kind" name="kind">
            <Select :items="KINDS" default-value="holiday" />
          </Field>
          <Field label="A word for Hana" name="note"><Textarea :rows="2" /></Field>
          <Button type="submit" variant="primary" :disabled="!days || days > LEFT">
            Ask
          </Button>
        </FieldGroup>
      </Form>
    </CardContent>
  </Card>
</template>
