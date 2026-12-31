<!-- The connection is gone. Work goes on, and what waits is sent when it is back. -->
<script setup lang="ts">
import { computed, ref, shallowRef, watchEffect } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-vue';

const online = ref(false);
const notes = shallowRef<readonly { text: string; sent: boolean }[]>([
  { text: 'Three frames are out', sent: true },
  { text: 'The fourth is stuck', sent: false },
]);
const text = ref('');
const waiting = computed(() => notes.value.filter(({ sent }) => !sent).length);
// Stands in for your queue: with a connection, one note goes out after the other.
watchEffect(
  (onCleanup) => {
    void [notes.value];
    if (!online.value || !waiting.value) return;
    const timer = setTimeout(() => {
      notes.value = ((all) => {
        const at = all.findIndex(({ sent }) => !sent);
        return all.map((one, i) => (i === at ? { ...one, sent: true } : one));
      })(notes.value);
    }, 600);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 600px; margin-inline: auto">
    <Alert :tone="!online ? 'warning' : waiting ? 'info' : 'success'" live="polite">
      <AlertTitle>
        {{ !online ? 'No connection' : waiting ? 'Sending' : 'Everything is sent' }}
      </AlertTitle>
      <AlertDescription>
        {{
          online
            ? `${waiting} still to go`
            : `Go on working. ${waiting} ${waiting === 1 ? 'note waits' : 'notes wait'} on this device.`
        }}
      </AlertDescription>
    </Alert>
    <Switch label="Connected" v-model="online" />
    <Form
      @submit="
        () => {
          notes = [...notes, { text, sent: false }];
          text = '';
        }
      "
    >
      <Stack direction="row" :gap="2" align="end">
        <div style="flex: 1">
          <Field label="Note" required>
            <Input autocomplete="off" v-model="text" />
          </Field>
        </div>
        <Button type="submit">Add</Button>
      </Stack>
    </Form>
    <ItemList divided aria-label="Notes">
      <li v-for="({ text, sent }, i) in notes" :key="i">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ text }}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge size="sm" :tone="sent ? 'success' : 'warning'">
              {{ sent ? 'Sent' : 'Waits' }}
            </Badge>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
