<!-- A sum with its currency, and what it is in yours, at the rate of a day. -->
<script lang="ts">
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
  } from '@flowact/ui-svelte';

  /** Euros for one of each. Put the rates of your own source here. */
  const RATES = { EUR: 1, USD: 0.92, GBP: 1.17, JPY: 0.0061 } as const;
  type Code = keyof typeof RATES;
  const CODES = Object.keys(RATES).map((value) => ({ value, label: value }));
  const show = (sum: number, currency: string) =>
    new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(sum);

  let sum = $state<number | null>(1850);
  let code = $state<Code>('USD');
  let fee = $state(true);
  const euros = $derived((sum ?? 0) * RATES[code]);
  const cost = $derived(fee && code !== 'EUR' ? euros * 0.015 : 0);
</script>

<Stack gap={4} style="max-inline-size: 420px; margin-inline: auto">
  <Stack direction="row" gap={2} align="end">
    <div style="flex: 1">
      <Field label="Sum on the bill">
        <NumberInput
          min={0}
          step={code === 'JPY' ? 100 : 10}
          value={sum}
          onChange={(next) => {
            sum = next;
          }}
        />
      </Field>
    </div>
    <div style="inline-size: 96px">
      <Field label="Currency">
        <NativeSelect
          items={CODES}
          value={code}
          onChange={(next) => {
            code = next as Code;
          }}
        />
      </Field>
    </div>
  </Stack>
  <Switch
    label="The bank takes 1.5% for the change"
    checked={fee}
    disabled={code === 'EUR'}
    onChange={(next: boolean) => {
      fee = next;
    }}
  />
  <DataList divided>
    <DataListItem>
      <DataListLabel>On the bill</DataListLabel>
      <DataListValue>{show(sum ?? 0, code)}</DataListValue>
    </DataListItem>
    {#if code !== 'EUR'}
      <DataListItem>
        <DataListLabel>One {code}</DataListLabel>
        <DataListValue>{RATES[code]} euros, January 18</DataListValue>
      </DataListItem>
    {/if}
    {#if cost > 0}
      <DataListItem>
        <DataListLabel>The bank</DataListLabel>
        <DataListValue>{show(cost, 'EUR')}</DataListValue>
      </DataListItem>
    {/if}
  </DataList>
  <Text role="status" weight="bold" size="lg">You pay {show(euros + cost, 'EUR')}</Text>
</Stack>
