<!-- What is late, by how much, and one press to ask or to give it a new day. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
} from '@flowact/ui-vue';

const LATE = [
  { id: 1, name: 'Old mill valves', who: 'Ruth Okafor', days: 9 },
  { id: 2, name: 'Pier 3 drawings', who: 'Ola Berg', days: 4 },
  { id: 3, name: 'Order the door', who: 'Kenji Arai', days: 2 },
  { id: 4, name: 'Send the permit', who: 'Hana Seo', days: 1 },
];

const asked = shallowRef<readonly number[]>([]);
const moved = shallowRef<Readonly<Record<number, string>>>({});
const left = computed(() => LATE.filter(({ id }) => !moved.value[id]));
</script>

<template>
  <Card style="max-inline-size: 680px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Late work</CardTitle>
      <CardDescription role="status">
        {{
          left.length
            ? `${left.length} tasks, ${left.reduce((sum, one) => sum + one.days, 0)} days in all`
            : 'Nothing is late'
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <ItemList divided>
        <li v-for="{ id, name, who, days } in LATE" :key="id">
          <Item size="sm" style="flex-wrap: wrap">
            <ItemContent style="flex: 1 1 180px">
              <ItemTitle>{{ name }}</ItemTitle>
              <ItemDescription>{{ who }}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Badge v-if="moved[id]" tone="success">New day: {{ moved[id] }}</Badge>
              <template v-else>
                <Badge :tone="days > 3 ? 'danger' : 'warning'">
                  {{ days }} {{ days === 1 ? 'day' : 'days' }}
                </Badge>
                <Button
                  size="sm"
                  :disabled="asked.includes(id)"
                  :aria-label="`${asked.includes(id) ? 'Asked' : 'Ask'}: ${who} about ${name}`"
                  @press="asked = [...asked, id]"
                >
                  {{ asked.includes(id) ? 'Asked' : 'Ask' }}
                </Button>
                <DropdownMenu
                  align="end"
                  :items="
                    ['Tomorrow', 'Friday', 'Next Monday'].map((label) => ({
                      value: label,
                      label,
                    }))
                  "
                  @select="
                    (to) => {
                      moved = { ...moved, [id]: to };
                    }
                  "
                >
                  <template #trigger="props">
                    <Button
                      size="sm"
                      :aria-label="`New day for ${name}`"
                      v-bind="props"
                    >
                      New day
                    </Button>
                  </template>
                </DropdownMenu>
              </template>
            </ItemActions>
          </Item>
        </li>
      </ItemList>
    </CardContent>
  </Card>
</template>
