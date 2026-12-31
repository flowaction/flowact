<!-- Requests that wait for you: say yes, or no with a reason. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  Empty,
  EmptyActions,
  EmptyTitle,
  Field,
  Form,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Tabs,
  Textarea,
  toast,
} from '@flowact/ui-vue';

interface Ask {
  readonly who: string;
  readonly days: string;
  readonly note: string;
  readonly said?: 'yes' | 'no';
  readonly why?: string;
}
const FIRST: readonly Ask[] = [
  { who: 'Ola Berg', days: 'February 8 to 12', note: 'Nobody else is away' },
  {
    who: 'Ruth Okafor',
    days: 'February 11 to 19',
    note: 'Ola is away for two of the days',
  },
  { who: 'Kenji Arai', days: 'January 28', note: 'The glass is due that day' },
];

const asks = shallowRef(FIRST);
const tab = ref('open');
const no = ref<string>();
const say = (who: string, said: 'yes' | 'no', why?: string) => {
  const asksBefore = asks.value;
  asks.value = asksBefore.map((one) =>
    one.who === who ? { ...one, said, ...(why && { why }) } : one
  );
  toast(`${who} gets your answer`, {
    action: {
      label: 'Undo',
      onPress: () => {
        asks.value = asksBefore;
      },
    },
  });
};
const shown = computed(() =>
  asks.value.filter((one) => (tab.value === 'open' ? !one.said : one.said))
);
</script>

<template>
  <Stack :gap="3">
    <Tabs
      label="Requests"
      :items="[
        {
          value: 'open',
          label: 'Waiting',
          count: asks.filter((one) => !one.said).length,
        },
        {
          value: 'done',
          label: 'Answered',
          count: asks.filter((one) => one.said).length,
        },
      ]"
      v-model="tab"
    />
    <ItemList v-if="shown.length" divided>
      <li v-for="one in shown" :key="one.who">
        <Item style="flex-wrap: wrap">
          <ItemMedia><Avatar :name="one.who" decorative /></ItemMedia>
          <ItemContent style="flex: 1 1 180px">
            <ItemTitle>{{ one.who }}, {{ one.days }}</ItemTitle>
            <ItemDescription>{{ one.why ?? one.note }}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge v-if="one.said" :tone="one.said === 'yes' ? 'success' : 'danger'">
              {{ one.said === 'yes' ? 'Approved' : 'Refused' }}
            </Badge>
            <template v-else>
              <Button
                size="sm"
                variant="primary"
                @press="say(one.who, 'yes')"
                :aria-label="`Approve ${one.who}`"
              >
                Approve
              </Button>
              <Button size="sm" @press="no = one.who" :aria-label="`Refuse ${one.who}`">
                Refuse
              </Button>
            </template>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Empty v-else style="margin-inline: auto">
      <EmptyTitle>
        {{ tab === 'open' ? 'Nothing waits for you' : 'No answers yet' }}
      </EmptyTitle>
      <EmptyActions>
        <Button
          @press="
            asks = FIRST;
            tab = 'open';
          "
        >
          Start again
        </Button>
      </EmptyActions>
    </Empty>
    <Dialog
      :title="`Refuse ${no ?? ''}?`"
      size="sm"
      :open="!!no"
      @update:open="
        (open) => {
          if (!open) no = undefined;
        }
      "
    >
      <Form
        @submit="
          ({ why }) => {
            say(no!, 'no', String(why));
            no = undefined;
          }
        "
      >
        <Stack :gap="4">
          <Field
            label="Reason"
            name="why"
            required
            description="They read this word for word."
          >
            <Textarea :rows="3" />
          </Field>
          <Button type="submit" variant="primary" tone="danger">Refuse</Button>
        </Stack>
      </Form>
    </Dialog>
  </Stack>
</template>
