<!-- Goals of a month as rings, and what is still missing. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  ProgressCircle,
  Stack,
  Text,
} from '@flowact/ui-vue';

const GOALS = [
  { name: 'New customers', now: 34, goal: 40 },
  { name: 'Visits', now: 118, goal: 110 },
  { name: 'Offers sent', now: 21, goal: 50 },
];

const goals = shallowRef(GOALS);
</script>

<template>
  <Columns :columns="{ base: 1, sm: 3 }" :gap="3">
    <Column v-for="{ name, now, goal } in goals" :key="name">
      <Card>
        <CardContent>
          <Stack :gap="3" align="center">
            <Text weight="medium">{{ name }}</Text>
            <ProgressCircle
              :label="name"
              size="lg"
              :value="Math.min(now, goal)"
              :max="goal"
              show-value
              :format-value="() => `${Math.round((now / goal) * 100)}%`"
              :tone="
                Math.round((now / goal) * 100) >= 100
                  ? 'success'
                  : Math.round((now / goal) * 100) < 50
                    ? 'danger'
                    : 'primary'
              "
            />
            <Text size="sm" tone="muted">
              {{ now >= goal ? `${now} of ${goal}, done` : `${goal - now} to go` }}
            </Text>
            <Stack direction="row" :gap="2">
              <Button
                size="sm"
                :aria-label="`Lower the goal of ${name}`"
                :disabled="goal <= 10"
                @press="
                  goals = goals.map((one) =>
                    one.name === name ? { ...one, goal: goal - 10 } : one
                  )
                "
              >
                Lower
              </Button>
              <Button
                size="sm"
                :aria-label="`Raise the goal of ${name}`"
                @press="
                  goals = goals.map((one) =>
                    one.name === name ? { ...one, goal: goal + 10 } : one
                  )
                "
              >
                Raise
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Column>
  </Columns>
</template>
