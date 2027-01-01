<script lang="ts">
  import type { DateValue } from '@flowact/ui';
  import { mountMonthPicker } from '@flowact/ui/internal';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountMonthPicker} cls="fs-month-picker" set={() => (props['unit'] === 'quarter' ? 'quarterPicker' : 'monthPicker')} />
