<script lang="ts">
  import type { AccordionItemProps, AccordionProps } from '@flowact/ui';
  import { AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from '@ui-sdk/svelte/accordion';
  import { getContext, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import AccordionTitle from './AccordionTitle.svelte';

  const { value, label, disabled, class: extra, children, ...rest }: AccordionItemProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const look = getContext<() => { level: number } & Pick<AccordionProps, 'icon' | 'iconPosition'>>('fs-accordion');
</script>

<AccordionItem {...rest as object} {value} disabled={disabled === true} class={['fs-acc-item', disabled && 'is-disabled', extra].filter(Boolean).join(' ')}>
  <AccordionHeader class="fs-acc-head">
    {#snippet render({ props })}
      <svelte:element this={`h${look().level}`} {...props}>
        <AccordionTrigger class="fs-acc-trigger"><AccordionTitle {label} icon={look().icon} iconPosition={look().iconPosition} /></AccordionTrigger>
      </svelte:element>
    {/snippet}
  </AccordionHeader>
  <AccordionPanel class="fs-acc-panel"><div class="fs-acc-body">{@render children?.()}</div></AccordionPanel>
</AccordionItem>
