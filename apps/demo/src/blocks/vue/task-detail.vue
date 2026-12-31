<!-- Opens a task of the plan in a panel, and writes what you change back to the plan. -->
<script setup lang="ts">
import { ref } from 'vue';
import { Gantt } from '@flowact/vue';
import type { OpenInfo } from '@flowact/dom';
import {
  Button,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Input,
  NumberInput,
  Select,
  Sheet,
  Slider,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';
import {
  calendar,
  columns,
  DAY,
  dayText,
  fields,
  isTask,
  makePlan,
  PEOPLE,
  type Task,
} from './plan.ts';

const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

const { store, scheduler } = makePlan();
const open = ref(false);
const task = ref<Task>();
const show = (next?: Task) => {
  if (next && isTask(next)) {
    task.value = next;
    open.value = true;
  }
};
const save = ({ name, days, who, done }: FormValues) => {
  store.transact((draft) =>
    draft.update(task.value!.id, {
      name: String(name),
      duration: Number(days) * DAY,
      progress: Number(done) / 100,
      who: who ? [{ resource: String(who) }] : [],
    })
  );
  open.value = false;
  toast.success(`${String(name)} saved`, {
    action: { label: 'Undo', onPress: () => void store.undo() },
  });
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text tone="muted" size="sm">Double click a bar, or press the button.</Text>
      <Button @press="show(store.get('glass'))">Open Install the glass</Button>
    </Stack>
    <div style="height: 330px">
      <Gantt
        :store="store"
        :fields="fields"
        :scheduler="scheduler"
        :calendar="calendar"
        :columns="columns"
        tree-column="name"
        :grid-width="180"
        @open="({ id }: OpenInfo<Task>) => show(store.get(id))"
        zone="UTC"
        locale="en-US"
        label="Greenhouse retrofit"
      />
    </div>
    <Sheet
      :title="task?.name ?? 'Task'"
      :description="`${dayText(task?.start)} to ${dayText(task?.end)}`"
      v-model:open="open"
    >
      <Form v-if="task" @submit="save">
        <FieldGroup>
          <Field label="Name" name="name" required>
            <Input :default-value="task.name" />
          </Field>
          <Field label="Working days" name="days" required>
            <NumberInput
              :min="1"
              :max="60"
              :default-value="(task.duration ?? DAY) / DAY"
            />
          </Field>
          <Field label="Who" name="who">
            <Select
              :items="WHO"
              clearable
              placeholder="Nobody yet"
              :default-value="String(task.who?.[0]?.resource ?? '') || null"
            />
          </Field>
          <Field label="Done" name="done">
            <Slider
              :step="10"
              :default-value="Math.round((task.progress ?? 0) * 100)"
              value-label="text"
              :format="(value) => `${value}%`"
            />
          </Field>
          <Button type="submit" variant="primary">Save</Button>
        </FieldGroup>
      </Form>
    </Sheet>
  </Stack>
</template>
