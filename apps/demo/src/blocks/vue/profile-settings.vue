<!-- Your picture, your name, and what the others see, with a card that shows it. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  Field,
  FileUpload,
  Form,
  Input,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@flowact/ui-vue';

const FIRST = {
  name: 'Hana Seo',
  role: 'Site lead',
  about: 'I open the site at eight.',
  mail: true,
};

const saved = shallowRef(FIRST);
const me = shallowRef(FIRST);
const src = ref<string>();
const changed = computed(
  () => JSON.stringify(me.value) !== JSON.stringify(saved.value)
);
const pick = (file?: File) => {
  if (src.value) URL.revokeObjectURL(src.value);
  src.value = file && URL.createObjectURL(file);
};
</script>

<template>
  <Columns :columns="{ base: 1, md: 5 }" :gap="5">
    <Column :span="{ base: 1, md: 3 }">
      <Form
        @submit="
          () => {
            saved = me;
          }
        "
      >
        <Stack :gap="4">
          <FileUpload
            aria-label="Your picture"
            accept="image/*"
            :max-size="2_000_000"
            variant="button"
            :list="false"
            description="Up to 2 MB"
            @update:model-value="(files) => pick(files.at(-1))"
          />
          <Field label="Name" required>
            <Input
              autocomplete="name"
              :model-value="me.name"
              @update:model-value="
                (name) => {
                  me = { ...me, name };
                }
              "
            />
          </Field>
          <Field label="What you do">
            <Input
              :model-value="me.role"
              @update:model-value="
                (role) => {
                  me = { ...me, role };
                }
              "
            />
          </Field>
          <Field label="A few words">
            <Textarea
              :rows="2"
              :maxlength="80"
              :model-value="me.about"
              @update:model-value="
                (about) => {
                  me = { ...me, about };
                }
              "
            />
          </Field>
          <Switch
            label="Show my address to the others"
            :model-value="me.mail"
            @update:model-value="
              (mail) => {
                me = { ...me, mail };
              }
            "
          />
          <Stack direction="row" :gap="2" align="center" justify="end">
            <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
              {{ changed ? 'Not saved' : 'Saved' }}
            </Text>
            <Button variant="ghost" :disabled="!changed" @press="me = saved">
              Undo
            </Button>
            <Button type="submit" variant="primary" :disabled="!changed">Save</Button>
          </Stack>
        </Stack>
      </Form>
    </Column>
    <Column :span="{ base: 1, md: 2 }">
      <Stack :gap="2">
        <Text size="sm" tone="muted">What the others see</Text>
        <Card>
          <CardContent>
            <Stack :gap="3" align="center">
              <Avatar
                :name="me.name || '?'"
                size="lg"
                decorative
                :src="src ? src : undefined"
              />
              <Stack :gap="0" align="center">
                <Text weight="medium">{{ me.name }}</Text>
                <Text size="sm" tone="muted">{{ me.role }}</Text>
              </Stack>
              <Text style="text-align: center; overflow-wrap: anywhere">
                {{ me.about }}
              </Text>
              <Text v-if="me.mail" size="sm" tone="muted">hana@example.com</Text>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Column>
  </Columns>
</template>
