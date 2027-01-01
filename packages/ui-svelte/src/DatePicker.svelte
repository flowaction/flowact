<script lang="ts">
  import type { DateValue } from '@flowact/ui';
  import { mountDatePicker } from '@flowact/ui/internal';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountDatePicker} cls="fs-date-picker" set="datePicker" />
