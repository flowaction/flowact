<!-- A new password with its rules, each one marked as soon as it is kept. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Form,
  PasswordInput,
  Progress,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';
import { line } from '@flowact/theme/icons/line';

const RULES = [
  { text: 'Twelve characters or more', keeps: (word: string) => word.length >= 12 },
  {
    text: 'A small and a capital letter',
    keeps: (word: string) => /[a-z]/.test(word) && /[A-Z]/.test(word),
  },
  { text: 'A number or a sign', keeps: (word: string) => /[^a-zA-Z]/.test(word) },
  {
    text: 'Not your name',
    keeps: (word: string) => word !== '' && !/hana|seo/i.test(word),
  },
];
const NAMES = ['Not a password yet', 'Weak', 'Fair', 'Good', 'Strong'];

const word = ref('greenHouse');
const kept = computed(() => RULES.filter(({ keeps }) => keeps(word.value)).length);
</script>

<template>
  <Card style="max-inline-size: 420px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Choose a new password</CardTitle></CardHeader>
    <CardContent>
      <Form
        @submit="
          () => {
            word = '';
            void toast.success('Your password is changed');
          }
        "
      >
        <Stack :gap="4">
          <Field label="New password">
            <PasswordInput auto-complete="new-password" v-model="word" />
          </Field>
          <Stack :gap="2">
            <Progress
              label="Strength"
              hide-label
              size="sm"
              :value="kept"
              :max="4"
              :tone="kept < 2 ? 'danger' : kept < 4 ? 'warning' : 'success'"
            />
            <Text size="sm" weight="medium" role="status">{{ NAMES[kept] }}</Text>
          </Stack>
          <Stack as="ul" :gap="2" style="margin: 0; padding: 0; list-style: none">
            <Stack
              v-for="{ text, keeps } in RULES"
              :key="text"
              as="li"
              direction="row"
              :gap="2"
              align="center"
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                :stroke="keeps(word) ? 'var(--fs-success)' : 'currentColor'"
                stroke-width="2"
                :aria-label="keeps(word) ? 'Kept' : 'Not yet'"
                role="img"
                :opacity="keeps(word) ? 1 : 0.4"
              >
                <path :d="keeps(word) ? line.icons.check! : 'M6 12h12'" />
              </svg>
              <Text size="sm">{{ text }}</Text>
            </Stack>
          </Stack>
          <Button type="submit" variant="primary" :disabled="kept < 4">
            Change the password
          </Button>
        </Stack>
      </Form>
    </CardContent>
  </Card>
</template>
