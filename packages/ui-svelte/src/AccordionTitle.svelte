<script lang="ts">
  import { mountChevron, type AccordionProps } from '@flowact/ui';
  import { mountMinus, mountPlus, triggerIcons } from '@flowact/ui/internal';

  // What a trigger shows, in an accordion and in a collapsible.
  const { label, icon, iconPosition }: { label: string; icon?: AccordionProps['icon'] | undefined; iconPosition?: AccordionProps['iconPosition'] | undefined } = $props();
  const MOUNT = { chevron: mountChevron, plus: mountPlus, minus: mountMinus };
</script>

<span class="fs-acc-title">{label}</span>
{#each triggerIcons(icon, iconPosition) as one (one.name)}<span class={one.class} {@attach MOUNT[one.name]}></span>{/each}
