<script lang="ts">
  import { mountCheck, type StepItem } from '@flowact/ui';
  import { mountAlert } from '@flowact/ui/internal';
  import { StepperIndicator } from '@ui-sdk/svelte/stepper';
  import type { Component } from 'svelte';
  import ItemIcon from './ItemIcon.svelte';

  const { item, index }: { item: StepItem<string | Component>; index: number } = $props();
</script>

<StepperIndicator class="fs-step-mark">
  <span class="fs-step-number">{#if item.loading}<span class="fs-spinner"></span>{:else if item.invalid}<span {@attach mountAlert}></span>{:else if item.icon !== undefined}<ItemIcon icon={item.icon} />{:else}{index + 1}{/if}</span>
  {#if !item.invalid && !item.loading}<span class="fs-step-done" {@attach mountCheck}></span>{/if}
</StepperIndicator>
