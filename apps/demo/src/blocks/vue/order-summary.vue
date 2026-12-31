<!-- What is in the order, a code that lowers it, and what is left to pay. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  Form,
  Input,
  NumberInput,
  RadioGroup,
  Separator,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const FIRST = [
  { id: 'lamp', name: 'Desk lamp', price: 48, count: 2 },
  { id: 'stool', name: 'Step stool', price: 65, count: 1 },
];
const SHIP = [
  { value: '0', label: 'In five days', description: 'Free' },
  { value: '12', label: 'Tomorrow', description: '12 euros' },
];
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

const lines = shallowRef(FIRST);
const ship = ref('0');
const code = ref('');
const status = ref<'none' | 'good' | 'bad'>('none');
const sum = computed(() =>
  lines.value.reduce((all, one) => all + one.price * one.count, 0)
);
const off = computed(() => (status.value === 'good' ? sum.value * 0.1 : 0));
const count = (id: string, next: number | null) => {
  lines.value = lines.value.map((one) =>
    one.id === id ? { ...one, count: next ?? 1 } : one
  );
};
</script>

<template>
  <Card style="max-inline-size: 480px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Your order</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <template v-if="lines.length">
          <Stack v-for="{ id, name, price, count: n } in lines" :key="id" :gap="2">
            <Stack direction="row" :gap="3" justify="between">
              <Text weight="medium">{{ name }}</Text>
              <Text>{{ money.format(price * n) }}</Text>
            </Stack>
            <Stack direction="row" :gap="2" align="center" justify="between">
              <div style="inline-size: 100px">
                <NumberInput
                  size="sm"
                  :aria-label="`How many: ${name}`"
                  :min="1"
                  :max="20"
                  :model-value="n"
                  @update:model-value="(next) => count(id, next)"
                />
              </div>
              <Button
                size="sm"
                variant="ghost"
                :aria-label="`Take out ${name}`"
                @press="lines = lines.filter((one) => one.id !== id)"
              >
                Take out
              </Button>
            </Stack>
          </Stack>
        </template>
        <Stack v-else direction="row" :gap="3" align="center">
          <Text tone="muted" style="flex: 1">The order is empty.</Text>
          <Button size="sm" @press="lines = FIRST">Start again</Button>
        </Stack>
        <Separator />
        <RadioGroup label="When" :items="SHIP" v-model="ship" />
        <Form
          @submit="
            () => {
              status = code.trim().toUpperCase() === 'SPRING' ? 'good' : 'bad';
            }
          "
        >
          <Stack direction="row" :gap="2" align="end">
            <div style="flex: 1">
              <Field label="Code">
                <Input
                  :model-value="code"
                  @update:model-value="
                    (next) => {
                      code = next;
                      status = 'none';
                    }
                  "
                />
              </Field>
            </div>
            <Button type="submit" :disabled="!code">Use it</Button>
          </Stack>
          <Text size="sm" role="status" :tone="status === 'bad' ? 'danger' : 'muted'">
            {{
              status === 'bad'
                ? 'This code is not known.'
                : 'Here, SPRING takes 10% off.'
            }}
          </Text>
        </Form>
        <DataList size="sm">
          <DataListItem
            v-for="[label, value] in [
              ['Things', money.format(sum)],
              ...(off ? [['Code', `-${money.format(off)}`]] : []),
              ['Shipping', Number(ship) ? money.format(Number(ship)) : 'Free'],
            ]"
            :key="label"
          >
            <DataListLabel>{{ label }}</DataListLabel>
            <DataListValue style="text-align: end">{{ value }}</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>To pay</DataListLabel>
            <DataListValue style="text-align: end">
              <strong>
                {{ money.format(lines.length ? sum - off + Number(ship) : 0) }}
              </strong>
            </DataListValue>
          </DataListItem>
        </DataList>
        <Button
          variant="primary"
          :disabled="!lines.length"
          @press="toast.success('On to the payment')"
        >
          Go to the payment
        </Button>
      </Stack>
    </CardContent>
  </Card>
</template>
