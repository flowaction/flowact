<!-- Four numbers, each with what it was before. -->
<script lang="ts">
  import {
    Columns,
    Stat,
    StatChange,
    StatDescription,
    StatLabel,
    StatUnit,
    StatValue,
  } from '@flowact/ui-svelte';

  const NUMBERS = [
    { label: 'Orders', value: '1,284', change: '12%', up: true, good: true },
    { label: 'Late', value: '18', change: '5', up: false, good: true },
    {
      label: 'Hours to pack',
      value: '6.4',
      unit: 'h',
      change: '0.8 h',
      up: true,
      good: false,
    },
    {
      label: 'Returned',
      value: '2.1',
      unit: '%',
      change: '0.3%',
      up: false,
      good: true,
    },
  ];
</script>

<Columns columns={{ base: 2, md: 4 }} gap={6}>
  {#each NUMBERS as { label, value, unit, change, up, good } (label)}
    <Stat>
      <StatLabel>{label}</StatLabel>
      <StatValue>
        {value}{#if unit}
          <StatUnit>{unit}</StatUnit>
        {/if}
      </StatValue>
      <StatChange direction={up ? 'up' : 'down'} tone={good ? 'success' : 'danger'}>
        {change}
      </StatChange>
      <StatDescription>Compared with December</StatDescription>
    </Stat>
  {/each}
</Columns>
