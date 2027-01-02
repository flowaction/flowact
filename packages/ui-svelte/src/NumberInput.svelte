<script lang="ts">
  import { mountChevron, type NumberInputProps } from '@flowact/ui';
  import { adoptWith, inputAttrs, keepTyped, mountMinus, mountNumber, mountPlus, NUMBER_BUTTON, NUMBER_INPUT_CSS, NUMBER_INPUT_MESSAGES, numberFormat } from '@flowact/ui/internal';
  import { useLocale, useMessages } from '@flowact/svelte/language';
  import { pageLocale } from '@ui-sdk/core';
  import { parseNumber } from '@ui-sdk/core/number';
  import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/svelte/number-input';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  // The class goes to the box, every other native attribute to the text input.
  let { value = $bindable(), defaultValue, onChange, onChangeEnd, min, max, step, largeStep, format, locale: region, prefix, suffix, stepper = 'stacked', wheel, size, name, form, required, disabled, readOnly, invalid, messages: said, class: extra, ...rest }: NumberInputProps & { onChange?: (value: number | null) => void; onChangeEnd?: (value: number | null) => void } & Omit<HTMLInputAttributes, keyof NumberInputProps> = $props();
  const messages = $derived.by(useMessages('numberInput', () => said));
  const locale = $derived.by(useLocale(() => region));
  const own = $derived(given({ step, min, max, format, locale }) as NumberInputProps);
  const sides = $derived(stepper === 'sides');
  const words = $derived({ ...NUMBER_INPUT_MESSAGES, ...messages });
</script>

{#snippet less()}<NumberInputDecrement {...NUMBER_BUTTON} class="fs-btn" aria-label={words.decrease}><span class="fs-select-chev" {@attach sides ? mountMinus : mountChevron}></span></NumberInputDecrement>{/snippet}
{#snippet more()}<NumberInputIncrement {...NUMBER_BUTTON} class="fs-btn" aria-label={words.increase}><span class={['fs-select-chev', !sides && 'fs-number-up']} {@attach sides ? mountPlus : mountChevron}></span></NumberInputIncrement>{/snippet}

<NumberInput
  {...given({ defaultValue, min, max, step, largeStep, format: numberFormat(own), locale, wheel, name, form, required, disabled, readOnly })}
  bind:value={() => value as number | null, () => {}}
  onValueChange={(next: number | null, change: Parameters<typeof keepTyped>[2]) => {
    if (keepTyped(own, next, change, parseNumber, pageLocale)) return;
    value = next;
    onChange?.(next);
  }}
  onValueCommit={(next: number | null) => onChangeEnd?.(next)}
  data-stepper={stepper}
  class={['fs-number', extra]}
  {@attach adoptWith(NUMBER_INPUT_CSS)}
  {@attach (el: HTMLElement) => mountNumber(el, () => own, parseNumber, pageLocale)}
>
  <NumberInputGroup {...inputAttrs({ size })} class="fs-field fs-input-group">
    {#if sides}{@render less()}{/if}
    {#if prefix}<span class="fs-input-addon">{prefix}</span>{/if}
    <NumberInputControl {...rest as object} {...inputAttrs({ invalid })} class="fs-input" />
    {#if suffix}<span class="fs-input-addon">{suffix}</span>{/if}
    {#if sides}{@render more()}{/if}
    {#if stepper === 'stacked'}<span class="fs-number-steps">{@render more()}{@render less()}</span>{/if}
  </NumberInputGroup>
</NumberInput>
