<!-- Other apps that work with this one: what each may do, and how to cut it off. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  AlertDialog,
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-vue';

interface App {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly may: readonly string[];
  readonly on: boolean;
  readonly broken?: boolean;
}
const FIRST: readonly App[] = [
  {
    id: 'mail',
    name: 'Mail',
    text: 'Letters become tasks',
    may: ['Read letters you mark', 'Write drafts'],
    on: true,
  },
  {
    id: 'books',
    name: 'Bookkeeping',
    text: 'Invoices go over by themselves',
    may: ['Read invoices'],
    on: true,
    broken: true,
  },
  {
    id: 'calendar',
    name: 'Calendar',
    text: 'Meetings on both sides',
    may: ['Read your calendar', 'Add meetings'],
    on: false,
  },
];

const apps = shallowRef(FIRST);
const asking = ref<App>();
const put = (id: string, next: Partial<App>) => {
  apps.value = apps.value.map((one) => (one.id === id ? { ...one, ...next } : one));
};
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 640px; margin-inline: auto">
    <ItemList divided>
      <li v-for="app in apps" :key="app.id">
        <Item style="flex-wrap: wrap">
          <ItemContent style="flex: 1 1 200px">
            <ItemTitle>
              {{ app.name }}
              <Badge v-if="app.on" size="sm" :tone="app.broken ? 'danger' : 'success'">
                {{ app.broken ? 'Has to sign in again' : 'Connected' }}
              </Badge>
            </ItemTitle>
            <ItemDescription>{{ app.text }}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <template v-if="app.on">
              <Button
                v-if="app.broken"
                size="sm"
                variant="primary"
                :aria-label="`Sign in again: ${app.name}`"
                @press="put(app.id, { broken: false })"
              >
                Sign in again
              </Button>
              <AlertDialog
                :title="`Cut off ${app.name}?`"
                description="What it brought so far stays."
                tone="danger"
                :messages="{ confirm: 'Cut it off' }"
                @confirm="put(app.id, { on: false, broken: false })"
              >
                <template #trigger="props">
                  <Button size="sm" :aria-label="`Cut off ${app.name}`" v-bind="props">
                    Cut off
                  </Button>
                </template>
              </AlertDialog>
            </template>
            <Button
              v-else
              size="sm"
              :aria-label="`Connect ${app.name}`"
              @press="asking = app"
            >
              Connect
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Dialog
      :title="`Connect ${asking?.name ?? ''}`"
      size="sm"
      :open="!!asking"
      @update:open="
        (open) => {
          if (!open) asking = undefined;
        }
      "
    >
      <Stack :gap="4">
        <Text>It will be able to:</Text>
        <ul style="margin: 0; padding-inline-start: 20px">
          <li v-for="one in asking?.may" :key="one">{{ one }}</li>
        </ul>
        <Stack direction="row" :gap="2" justify="end">
          <Button variant="ghost" @press="asking = undefined">Not now</Button>
          <Button
            variant="primary"
            @press="
              put(asking!.id, { on: true });
              asking = undefined;
            "
          >
            Allow it
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  </Stack>
</template>
