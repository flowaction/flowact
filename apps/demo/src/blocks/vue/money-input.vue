<!-- A sum with its currency, and what it is in yours, at the rate of a day. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  NativeSelect,
  NumberInput,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-vue';

/** Euros for one of each. Put the rates of your own source here. */
const RATES = { EUR: 1, USD: 0.92, GBP: 1.17, JPY: 0.0061 } as const;
type Code = keyof typeof RATES;
const CODES = Object.keys(RATES).map((value) => ({ value, label: value }));
const show = (sum: number, currency: string) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(sum);

const sum = ref<number | null>(1850);
const code = ref<Code>('USD');
const fee = ref(true);
const euros = computed(() => (sum.value ?? 0) * RATES[code.value]);
const cost = computed(() =>
  fee.value && code.value !== 'EUR' ? euros.value * 0.015 : 0
);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 420px; margin-inline: auto">
    <Stack direction="row" :gap="2" align="end">
      <div style="flex: 1">
        <Field label="Sum on the bill">
          <NumberInput :min="0" :step="code === 'JPY' ? 100 : 10" v-model="sum" />
        </Field>
      </div>
      <div style="inline-size: 96px">
        <Field label="Currency">
          <NativeSelect
            :items="CODES"
            :model-value="code"
            @update:model-value="
              (next) => {
                code = next as Code;
              }
            "
          />
        </Field>
      </div>
    </Stack>
    <Switch
      label="The bank takes 1.5% for the change"
      v-model="fee"
      :disabled="code === 'EUR'"
    />
    <DataList divided>
      <DataListItem>
        <DataListLabel>On the bill</DataListLabel>
        <DataListValue>{{ show(sum ?? 0, code) }}</DataListValue>
      </DataListItem>
      <DataListItem v-if="code !== 'EUR'">
        <DataListLabel>One {{ code }}</DataListLabel>
        <DataListValue>{{ RATES[code] }} euros, January 18</DataListValue>
      </DataListItem>
      <DataListItem v-if="cost > 0">
        <DataListLabel>The bank</DataListLabel>
        <DataListValue>{{ show(cost, 'EUR') }}</DataListValue>
      </DataListItem>
    </DataList>
    <Text role="status" weight="bold" size="lg">
      You pay {{ show(euros + cost, 'EUR') }}
    </Text>
  </Stack>
</template>
