<!-- Three people for one job, side by side: what it costs, when it ends, and what it moves. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

const PEOPLE = [
  { name: 'Kenji Arai', end: 'January 28', cost: 2520, hours: 44, moves: 'Nothing' },
  {
    name: 'Lena Voss',
    end: 'January 27',
    cost: 2880,
    hours: 36,
    moves: 'West side doors, 2 days',
  },
  {
    name: 'Ola Berg',
    end: 'February 2',
    cost: 2100,
    hours: 52,
    moves: 'Pier 3 repair, 4 days',
  },
];
const FACTS = [
  { label: 'Done', read: (one: (typeof PEOPLE)[number]) => one.end },
  { label: 'Costs', read: (one: (typeof PEOPLE)[number]) => euros(one.cost) },
  {
    label: 'Hours in the week',
    read: (one: (typeof PEOPLE)[number]) => `${one.hours} of 40`,
  },
  { label: 'Moves', read: (one: (typeof PEOPLE)[number]) => one.moves },
];

const who = ref('Kenji Arai');
const chosen = computed(() => PEOPLE.find(({ name }) => name === who.value)!);
</script>

<template>
  <Stack :gap="4">
    <Columns :columns="{ base: 1, sm: 3 }" :gap="3">
      <Column v-for="one in PEOPLE" :key="one.name">
        <Card
          :style="{
            blockSize: '100%',
            outline: one.name === who ? '2px solid var(--fs-primary)' : undefined,
          }"
        >
          <CardContent>
            <Stack :gap="4">
              <Stack direction="row" :gap="2" align="center">
                <Avatar :name="one.name" size="sm" decorative />
                <Text weight="medium">{{ one.name }}</Text>
              </Stack>
              <DataList size="sm" orientation="vertical">
                <DataListItem v-for="{ label, read } in FACTS" :key="label">
                  <DataListLabel>{{ label }}</DataListLabel>
                  <DataListValue>{{ read(one) }}</DataListValue>
                </DataListItem>
              </DataList>
              <Badge
                v-if="one.hours > 40"
                size="sm"
                tone="warning"
                style="align-self: start"
              >
                {{ one.hours - 40 }} hours too many
              </Badge>
              <Button
                size="sm"
                :aria-pressed="one.name === who"
                :variant="one.name === who ? 'primary' : 'outline'"
                :aria-label="`${one.name === who ? 'Chosen' : 'Choose'}: ${one.name}`"
                @press="who = one.name"
              >
                {{ one.name === who ? 'Chosen' : 'Choose' }}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Column>
    </Columns>
    <Stack direction="row" :gap="3" align="center" justify="end" wrap>
      <Text role="status" tone="muted">
        Done {{ chosen.end }}, for {{ euros(chosen.cost) }}
      </Text>
      <Button variant="primary" @press="toast.success(`${who} sets the glass`)">
        Give the job to {{ who.split(' ')[0] }}
      </Button>
    </Stack>
  </Stack>
</template>
