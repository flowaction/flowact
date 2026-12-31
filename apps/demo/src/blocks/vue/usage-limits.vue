<!-- What of the plan is used up, when it starts over, and what more would cost. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Progress,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const USE = [
  { id: 'people', name: 'People', used: 18, of: 20, unit: '', price: 8, step: 5 },
  { id: 'space', name: 'Files', used: 96, of: 100, unit: ' GB', price: 5, step: 50 },
  {
    id: 'calls',
    name: 'Calls from your apps',
    used: 31_200,
    of: 100_000,
    unit: '',
    price: 10,
    step: 50_000,
  },
];
const number = new Intl.NumberFormat('en-US');

const more = shallowRef<Readonly<Record<string, number>>>({});
const cost = computed(() =>
  USE.reduce((sum, { id, price }) => sum + (more.value[id] ?? 0) * price, 0)
);
</script>

<template>
  <Card style="max-inline-size: 600px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Your plan this month</CardTitle>
      <CardDescription>It starts over on February 1.</CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="5">
        <Stack v-for="{ id, name, used, of, unit, step } in USE" :key="id" :gap="2">
          <Stack direction="row" :gap="2" align="center" wrap>
            <Text weight="medium" style="flex: 1">{{ name }}</Text>
            <Badge
              v-if="used / (of + (more[id] ?? 0) * step) >= 0.9"
              size="sm"
              tone="warning"
            >
              Almost full
            </Badge>
            <Text size="sm" tone="muted">
              {{ number.format(used) }} of
              {{ number.format(of + (more[id] ?? 0) * step) }}{{ unit }}
            </Text>
          </Stack>
          <Progress
            :label="`${name}, used`"
            hide-label
            size="sm"
            :value="used"
            :max="of + (more[id] ?? 0) * step"
            :tone="used / (of + (more[id] ?? 0) * step) >= 0.9 ? 'warning' : 'primary'"
          />
          <Stack direction="row" :gap="2" justify="end">
            <Button
              v-if="!!more[id]"
              size="sm"
              variant="ghost"
              :aria-label="`Less: ${name}`"
              @press="more = { ...more, [id]: more[id]! - 1 }"
            >
              Less
            </Button>
            <Button
              size="sm"
              :aria-label="`Add ${number.format(step)}${unit}: ${name}`"
              @press="more = { ...more, [id]: (more[id] ?? 0) + 1 }"
            >
              Add {{ number.format(step) }}{{ unit }}
            </Button>
          </Stack>
        </Stack>
      </Stack>
    </CardContent>
    <CardFooter style="gap: 8px; justify-content: space-between">
      <Text role="status">
        {{ cost ? `€${cost} more a month` : 'Nothing to pay on top' }}
      </Text>
      <Button
        variant="primary"
        :disabled="!cost"
        @press="
          more = {};
          toast.success('Your plan has grown');
        "
      >
        Buy it
      </Button>
    </CardFooter>
  </Card>
</template>
