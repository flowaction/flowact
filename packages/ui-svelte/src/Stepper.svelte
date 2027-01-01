<script lang="ts">
  import type { StepperProps } from '@flowact/ui';
  import { adoptWith, buttonLook, stepClass, stepNote, stepNumber, STEPPER_MESSAGES, STEPPER_STYLE, stepperAttrs, stepperClass } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Stepper, StepperDescription, StepperItem, StepperList, StepperNext, StepperPrevious, StepperSeparator, StepperTitle, StepperTrigger } from '@ui-sdk/svelte/stepper';
  import { setContext, type Component, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import StepMark from './StepMark.svelte';

  // The row of steps from `items`, and a `StepPanel` for each as its children.
  let { items, label, value = $bindable(), defaultValue, onChange, orientation, linear, clickable, loop, size, labelPlacement, controls, keepMounted, messages: said, class: extra, children: panels, ...rest }: StepperProps<string | Component> & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof StepperProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('stepper', () => said));
  const texts = $derived({ ...STEPPER_MESSAGES, ...messages });
  const cls = $derived(stepperClass({ ...(orientation && { orientation }), ...(labelPlacement && { labelPlacement }) }));
  setContext('fs-stepper', () => keepMounted === true);
</script>

<Stepper
  {...rest as object}
  {...{ defaultValue } as object}
  {...stepperAttrs({ label, ...(size && { size }) })}
  orientation={orientation ?? 'horizontal'}
  linear={linear !== false}
  loop={loop !== false}
  class={extra ? `${cls} ${extra}` : cls}
  bind:value={() => value as string | null, (next: string | null | undefined) => {
    if (typeof next !== 'string') return;
    value = next;
    onChange?.(next);
  }}
  {@attach adoptWith(...STEPPER_STYLE)}
>
  <StepperList class="fs-steps">
    {#each items as item, index (item.value)}
      {@const note = stepNote(item, messages)}
      {@const number = stepNumber(item, index, clickable)}
      <StepperItem value={item.value} completed={item.completed ?? false} disabled={item.disabled ?? false} class={stepClass(item)}>
        {#snippet children({ status }: { status: string })}
          <div class="fs-step-main">
            {#if clickable === false}<span class="fs-step-press" aria-current={status === 'current' ? 'step' : undefined}><StepMark {item} {index} /></span>{:else}<StepperTrigger class="fs-step-press"><StepMark {item} {index} /></StepperTrigger>{/if}
            <div class="fs-step-text">
              <StepperTitle class="fs-step-title">{#if number}<span class="fs-sr">{number}</span>{/if}{item.label}</StepperTitle>
              <StepperDescription class="fs-step-note">{#if note.spoken}<span class="fs-sr">{`${note.spoken}. `}</span>{:else}<span class="fs-step-done fs-sr">{`${texts.completed}. `}</span>{/if}{note.text}</StepperDescription>
            </div>
          </div>
          {#if index < items.length - 1}<StepperSeparator class="fs-step-line" />{/if}
        {/snippet}
      </StepperItem>
    {/each}
  </StepperList>
  {@render panels?.()}
  {#if controls}
    <div class="fs-step-foot">
      <StepperPrevious class="fs-btn" {...buttonLook({ variant: 'outline' })}>{texts.previous}</StepperPrevious>
      <StepperNext class="fs-btn" {...buttonLook({ variant: 'primary' })}>{texts.next}</StepperNext>
    </div>
  {/if}
</Stepper>
