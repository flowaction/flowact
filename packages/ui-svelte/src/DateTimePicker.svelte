<script lang="ts">
  import type { DateValue } from '@flowact/ui';
  import { mountDateTimePicker } from '@flowact/ui/internal';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountDateTimePicker} cls="fs-date-picker" set="dateTimePicker" />
