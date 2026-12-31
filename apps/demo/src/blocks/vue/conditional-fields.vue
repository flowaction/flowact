<!-- Each answer decides what is asked next. What does not apply is not there. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  DatePicker,
  Empty,
  EmptyActions,
  EmptyTitle,
  Field,
  Form,
  Input,
  RadioGroup,
  Select,
  Stack,
  Switch,
  Textarea,
} from '@flowact/ui-vue';

const KINDS = [
  { value: 'repair', label: 'Something is broken' },
  { value: 'visit', label: 'I want a visit' },
  { value: 'bill', label: 'A question about a bill' },
];
const PARTS = ['Window', 'Door', 'Heating', 'Light'].map((value) => ({
  value,
  label: value,
}));

const kind = ref('repair');
const part = ref<string | null>(null);
const danger = ref(false);
const day = ref<string | null>(null);
const sent = ref(false);
</script>

<template>
  <Empty v-if="sent" style="margin-inline: auto">
    <EmptyTitle>
      {{
        danger && kind === 'repair' ? 'We call you in ten minutes' : 'We answer today'
      }}
    </EmptyTitle>
    <EmptyActions>
      <Button @press="sent = false">Ask something else</Button>
    </EmptyActions>
  </Empty>
  <Form
    v-else
    style="max-inline-size: 520px; margin-inline: auto"
    @submit="
      () => {
        sent = true;
      }
    "
  >
    <Stack :gap="4">
      <RadioGroup label="What is it about?" :items="KINDS" v-model="kind" />
      <template v-if="kind === 'repair'">
        <Field label="What is broken?" required>
          <Select :items="PARTS" placeholder="Choose one" v-model="part" />
        </Field>
        <Switch label="Somebody could get hurt" v-model="danger" />
        <Alert v-if="danger" tone="warning">
          <AlertTitle>Keep people away from it</AlertTitle>
          <AlertDescription>Leave a number, and we call you first.</AlertDescription>
        </Alert>
      </template>
      <Field
        v-if="kind === 'repair' && danger"
        label="Your number"
        name="phone"
        required
      >
        <Input type="tel" autocomplete="tel" />
      </Field>
      <Field v-if="kind === 'visit'" label="Which day suits you?" required>
        <DatePicker min="2027-01-19" v-model="day" />
      </Field>
      <Field
        v-if="kind === 'bill'"
        label="Number of the bill"
        name="bill"
        required
        description="At the top right, like 2027-014"
      >
        <Input />
      </Field>
      <Field label="Anything else?" name="more">
        <Textarea :rows="2" />
      </Field>
      <Stack direction="row" justify="end">
        <Button type="submit" variant="primary">Send</Button>
      </Stack>
    </Stack>
  </Form>
</template>
