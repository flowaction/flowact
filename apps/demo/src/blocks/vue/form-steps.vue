<!-- Three short steps and a look at everything before it is sent. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  DatePicker,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Input,
  NumberInput,
  Stack,
  Stepper,
  toast,
} from '@flowact/ui-vue';

const STEPS = [
  { value: 'who', label: 'Who' },
  { value: 'when', label: 'When' },
  { value: 'check', label: 'Check' },
];
const EMPTY = { name: '', mail: '', day: '2027-02-01', people: 4 };

const step = ref(0);
const said = shallowRef(EMPTY);
const next = (values: FormValues) => {
  const saidBefore = said.value;
  said.value = { ...saidBefore, ...values } as typeof saidBefore;
  if (step.value < 2) {
    step.value = step.value + 1;
    return;
  }
  toast.success(`The visit for ${saidBefore.name} is booked`);
  said.value = EMPTY;
  step.value = 0;
};
</script>

<template>
  <Stack :gap="5" style="max-inline-size: 560px; margin-inline: auto">
    <Stepper
      label="Book a visit"
      :items="STEPS"
      :model-value="STEPS[step]!.value"
      :clickable="false"
    />
    <Form @submit="next" :key="step">
      <FieldGroup>
        <template v-if="step === 0">
          <Field label="Name" name="name" required>
            <Input :default-value="said.name" autocomplete="off" />
          </Field>
          <Field label="Mail" name="mail" required>
            <Input type="email" :default-value="said.mail" autocomplete="off" />
          </Field>
        </template>
        <template v-if="step === 1">
          <Field label="Day" name="day" required>
            <DatePicker :default-value="said.day" min="2027-01-20" />
          </Field>
          <Field label="People" name="people" required>
            <NumberInput :min="1" :max="20" :default-value="Number(said.people)" />
          </Field>
        </template>
        <DataList v-if="step === 2" divided>
          <DataListItem
            v-for="[label, value] in [
              ['Name', said.name],
              ['Mail', said.mail],
              ['Day', said.day],
              ['People', String(said.people)],
            ]"
            :key="label"
          >
            <DataListLabel>{{ label }}</DataListLabel>
            <DataListValue>{{ value }}</DataListValue>
          </DataListItem>
        </DataList>
        <Stack direction="row" justify="between">
          <Button variant="ghost" :disabled="!step" @press="step = step - 1">
            Back
          </Button>
          <Button type="submit" variant="primary">
            {{ step === 2 ? 'Book' : 'Next' }}
          </Button>
        </Stack>
      </FieldGroup>
    </Form>
  </Stack>
</template>
