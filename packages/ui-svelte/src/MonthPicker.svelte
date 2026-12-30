<script lang="ts">
  import { mountMonthPicker, type DateValue } from '@flowact/ui';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountMonthPicker} cls="fs-month-picker" />
