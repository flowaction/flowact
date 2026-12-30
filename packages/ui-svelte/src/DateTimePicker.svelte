<script lang="ts">
  import { mountDateTimePicker, type DateValue } from '@flowact/ui';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountDateTimePicker} cls="fs-date-picker" />
