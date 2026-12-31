<!-- What is wrong with a long form, on top, with a link to each field. -->
<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watchEffect } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  Input,
  Link,
  Stack,
  toast,
} from '@flowact/ui-vue';

const FIELDS = [
  {
    id: 'name',
    label: 'Name of the project',
    wrong: (is: string) => !is.trim() && 'Give the project a name',
  },
  {
    id: 'email',
    label: 'Email of the customer',
    wrong: (is: string) =>
      !/^\S+@\S+\.\S+$/.test(is) && 'Write an address like name@example.com',
  },
  {
    id: 'budget',
    label: 'Budget in euros',
    wrong: (is: string) => !(Number(is) > 0) && 'Write a number above 0',
  },
  { id: 'place', label: 'Place', wrong: () => false as const },
];

const values = shallowRef<Readonly<Record<string, string>>>({
  name: '',
  email: 'clara@',
  budget: 'about 5000',
  place: 'Lisbon',
});
const tried = ref(false);
const top = useTemplateRef<HTMLDivElement>('top');
const wrong = computed(() =>
  FIELDS.flatMap((field) => {
    const text = field.wrong(values.value[field.id]!);
    return text ? [{ id: field.id, text }] : [];
  })
);
watchEffect(
  () => {
    if (tried.value) top.value?.focus();
  },
  { flush: 'post' }
);
const goTo = (id: string) => document.getElementById(`project-${id}`)?.focus();
const send = () => {
  if (!wrong.value.length) return void toast.success('The project is made');
  if (tried.value) top.value?.focus();
  tried.value = true;
};
</script>

<template>
  <form
    novalidate
    style="max-inline-size: 520px; margin-inline: auto"
    @submit="(event) => (event.preventDefault(), send())"
  >
    <Stack :gap="4">
      <div v-if="tried && wrong.length > 0" ref="top" :tabindex="-1">
        <Alert tone="danger">
          <AlertTitle>
            {{ wrong.length }}
            {{ wrong.length === 1 ? 'field needs' : 'fields need' }} another look
          </AlertTitle>
          <AlertDescription>
            <ul style="margin: 0; padding-inline-start: 18px">
              <li v-for="{ id, text } in wrong" :key="id">
                <Link
                  :href="`#project-${id}`"
                  @click="(event) => (event.preventDefault(), goTo(id))"
                >
                  {{ text }}
                </Link>
              </li>
            </ul>
          </AlertDescription>
        </Alert>
      </div>
      <Field
        v-for="{ id, label } in FIELDS"
        :key="id"
        :label="label"
        :error="tried ? wrong.find((one) => one.id === id)?.text : undefined"
      >
        <Input
          :id="`project-${id}`"
          :model-value="values[id]!"
          @update:model-value="
            (next) => {
              values = { ...values, [id]: next };
            }
          "
        />
      </Field>
      <Stack direction="row" justify="end">
        <Button type="submit" variant="primary">Make the project</Button>
      </Stack>
    </Stack>
  </form>
</template>
