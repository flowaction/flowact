<script lang="ts">
  import type { CollapsibleProps } from '@flowact/ui';
  import { ACCORDION_CSS, adoptWith } from '@flowact/ui/internal';
  import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/svelte/collapsible';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import AccordionTitle from './AccordionTitle.svelte';

  let { label, open = $bindable(), defaultOpen, onOpenChange, disabled, icon, iconPosition, keepMounted, hiddenUntilFound, class: extra, children, ...rest }: CollapsibleProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
</script>

<Collapsible
  {...rest as object}
  {...{ defaultOpen } as object}
  disabled={disabled === true}
  class={['fs-collapsible', disabled && 'is-disabled', extra].filter(Boolean).join(' ')}
  bind:open={() => open as boolean, (next: boolean | undefined) => {
    open = next === true;
    onOpenChange?.(next === true);
  }}
  {@attach adoptWith(ACCORDION_CSS)}
>
  <CollapsibleTrigger class="fs-acc-trigger"><AccordionTitle {label} {icon} {iconPosition} /></CollapsibleTrigger>
  <CollapsiblePanel class="fs-acc-panel is-single" keepMounted={keepMounted === true} hiddenUntilFound={hiddenUntilFound === true}><div class="fs-acc-body">{@render children?.()}</div></CollapsiblePanel>
</Collapsible>
