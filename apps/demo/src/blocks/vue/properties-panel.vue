<!-- The facts of a record at its side. Press one and change it where it stands. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Card,
  CardContent,
  Column,
  Columns,
  Combobox,
  DatePicker,
  Field,
  Heading,
  NumberInput,
  Select,
  Stack,
  TagsInput,
  Text,
} from '@flowact/ui-vue';

const STATES = ['Planned', 'At work', 'Done'].map((value) => ({ value, label: value }));
const PEOPLE = ['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((value) => ({
  value,
  label: value,
}));

const status = ref<string | null>('At work');
const who = ref<string | null>('Kenji Arai');
const due = ref<string | null>('2027-01-28');
const hours = ref<number | null>(48);
const labels = shallowRef<readonly string[]>(['glass', 'roof']);
</script>

<template>
  <Columns :columns="{ base: 1, md: 5 }" :gap="5">
    <Column :span="{ base: 1, md: 3 }">
      <Stack :gap="3">
        <Heading as="h3" :size="3">Install the glass</Heading>
        <Text>
          Twenty-four panes, from the west side to the east. Each bay is checked before
          the next one starts.
        </Text>
        <Text role="status" tone="muted" size="sm">
          {{ status }}, {{ who ?? 'nobody' }}, {{ hours ?? 0 }} hours{{
            due ? `, due on ${due}` : ', no day yet'
          }}
        </Text>
      </Stack>
    </Column>
    <Column :span="{ base: 1, md: 2 }">
      <Card>
        <CardContent>
          <Stack :gap="3">
            <Field label="State" orientation="horizontal">
              <Select size="sm" :items="STATES" v-model="status" />
            </Field>
            <Field label="Person" orientation="horizontal">
              <Combobox
                size="sm"
                :items="PEOPLE"
                placeholder="Nobody"
                clearable
                v-model="who"
              />
            </Field>
            <Field label="Due" orientation="horizontal">
              <DatePicker size="sm" v-model="due" />
            </Field>
            <Field label="Hours" orientation="horizontal">
              <NumberInput size="sm" :min="0" v-model="hours" />
            </Field>
            <Field label="Labels" orientation="horizontal">
              <TagsInput size="sm" v-model="labels" />
            </Field>
          </Stack>
        </CardContent>
      </Card>
    </Column>
  </Columns>
</template>
