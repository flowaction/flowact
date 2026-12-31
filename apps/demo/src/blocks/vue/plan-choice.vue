<!-- Three plans for a team: by month or by year, for as many people as you are. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Columns,
  NumberInput,
  Stack,
  Text,
  toast,
  ToggleGroup,
} from '@flowact/ui-vue';

const PLANS = [
  { name: 'Small', price: 0, max: 3, has: ['One project', 'Files up to 1 GB'] },
  {
    name: 'Team',
    price: 9,
    max: 50,
    has: ['Every project', 'Files up to 100 GB', 'Load of each person'],
  },
  {
    name: 'Company',
    price: 16,
    max: Infinity,
    has: ['Everything in Team', 'Roles and rights', 'Sign in with your own accounts'],
  },
];
const PAY = [
  { value: 'month', label: 'By month' },
  { value: 'year', label: 'By year' },
];

const pay = ref('year');
const people = ref(8);
const mine = ref('Team');
const sum = (price: number) =>
  Math.round(price * people.value * (pay.value === 'year' ? 0.8 : 1));
</script>

<template>
  <Stack :gap="5">
    <Stack direction="row" :gap="3" align="center" wrap>
      <ToggleGroup
        label="How you pay"
        :items="PAY"
        :model-value="[pay]"
        @update:model-value="
          ([next]) => {
            if (next) pay = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
      <div style="inline-size: 150px">
        <NumberInput
          aria-label="People"
          :min="1"
          :max="500"
          suffix="people"
          :model-value="people"
          @update:model-value="
            (next) => {
              people = next ?? 1;
            }
          "
        />
      </div>
      <Badge v-if="pay === 'year'" tone="success">A fifth less by year</Badge>
    </Stack>
    <Columns :columns="{ base: 1, md: 3 }" :gap="4">
      <Card
        v-for="{ name, price, max, has } in PLANS"
        :key="name"
        :style="{ outline: name === mine ? '2px solid var(--fs-primary)' : undefined }"
      >
        <CardHeader>
          <CardTitle as="h3">{{ name }}</CardTitle>
          <CardDescription>
            {{
              max === Infinity ? 'As many people as you like' : `Up to ${max} people`
            }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack :gap="4">
            <Stack direction="row" :gap="2" align="baseline">
              <Text as="strong" size="lg" weight="bold">€{{ sum(price) }}</Text>
              <Text tone="muted" size="sm">a month</Text>
            </Stack>
            <ul style="margin: 0; padding-inline-start: 18px; min-block-size: 78px">
              <li v-for="one in has" :key="one">{{ one }}</li>
            </ul>
            <Button
              :variant="name === mine ? 'secondary' : 'primary'"
              :disabled="name === mine || people > max"
              @press="
                mine = name;
                toast.success(`You are on ${name} now`);
              "
            >
              {{
                name === mine
                  ? 'Your plan'
                  : people > max
                    ? 'Too small for you'
                    : `Change to ${name}`
              }}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Columns>
  </Stack>
</template>
