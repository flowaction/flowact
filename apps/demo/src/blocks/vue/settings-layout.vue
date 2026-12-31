<!-- Settings with their own menu on the side. A page with changes says so, and waits for you to save. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Column,
  Columns,
  Field,
  FieldGroup,
  Heading,
  Input,
  Select,
  Stack,
  Switch,
  TabNav,
  toast,
} from '@flowact/ui-vue';

const PAGES = [
  { value: 'you', label: 'You', href: '#you' },
  { value: 'project', label: 'Project', href: '#project' },
  { value: 'language', label: 'Language', href: '#language' },
];
const FIRST = {
  name: 'Hana Seo',
  title: 'Site lead',
  project: 'Greenhouse retrofit',
  open: true,
  language: 'en',
  week: 'monday',
};
const KEYS: Readonly<Record<string, readonly (keyof typeof FIRST)[]>> = {
  you: ['name', 'title'],
  project: ['project', 'open'],
  language: ['language', 'week'],
};
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'de', label: 'German' },
];
const WEEKS = [
  { value: 'monday', label: 'Monday' },
  { value: 'sunday', label: 'Sunday' },
];

const page = ref('you');
const saved = shallowRef(FIRST);
const now = shallowRef(FIRST);
const put = (next: Partial<typeof FIRST>) => {
  now.value = { ...now.value, ...next };
};
const changed = (id: string) =>
  KEYS[id]!.some((key) => now.value[key] !== saved.value[key]);
</script>

<template>
  <Columns :columns="{ base: 1, md: 4 }" :gap="6">
    <Column>
      <TabNav
        label="Settings"
        :items="PAGES"
        :value="page"
        @navigate="
          (next, event) => {
            event.preventDefault();
            page = next;
          }
        "
        style="flex-direction: column; align-items: stretch"
      />
    </Column>
    <Column :span="{ base: 1, md: 3 }">
      <Stack :gap="5" style="max-inline-size: 520px">
        <Stack direction="row" :gap="2" align="center" style="min-block-size: 28px">
          <Heading as="h3" :size="3">
            {{ PAGES.find(({ value }) => value === page)!.label }}
          </Heading>
          <Badge v-if="changed(page)" size="sm" tone="warning">Not saved</Badge>
        </Stack>
        <FieldGroup>
          <template v-if="page === 'you'">
            <Field label="Name">
              <Input
                :model-value="now.name"
                @update:model-value="(name) => put({ name })"
              />
            </Field>
            <Field label="Title" description="Others see it beside your name.">
              <Input
                :model-value="now.title"
                @update:model-value="(title) => put({ title })"
              />
            </Field>
          </template>
          <template v-if="page === 'project'">
            <Field label="Name of the project">
              <Input
                :model-value="now.project"
                @update:model-value="(project) => put({ project })"
              />
            </Field>
            <Switch
              label="Everyone here can open it"
              :model-value="now.open"
              @update:model-value="(open) => put({ open })"
            />
          </template>
          <template v-if="page === 'language'">
            <Field label="Language">
              <Select
                :items="LANGUAGES"
                :model-value="now.language"
                @update:model-value="
                  (language: string | null) => language && put({ language })
                "
              />
            </Field>
            <Field label="A week starts on">
              <Select
                :items="WEEKS"
                :model-value="now.week"
                @update:model-value="(week: string | null) => week && put({ week })"
              />
            </Field>
          </template>
        </FieldGroup>
        <Stack direction="row" :gap="2">
          <Button
            variant="primary"
            :disabled="!changed(page)"
            @press="
              saved = now;
              toast.success('Saved');
            "
          >
            Save
          </Button>
          <Button variant="ghost" :disabled="!changed(page)" @press="now = saved">
            Undo
          </Button>
        </Stack>
      </Stack>
    </Column>
  </Columns>
</template>
