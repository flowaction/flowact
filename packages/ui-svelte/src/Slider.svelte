<script lang="ts">
  import type { SliderProps, SliderValue as Value } from '@flowact/ui';
  import { adoptWith, inputAttrs, SLIDER_CSS, sliderEntries, sliderMarks, submitAs, thumbLabel, thumbsOf, thumbText } from '@flowact/ui/internal';
  import { useLocale, useMessages } from '@flowact/svelte/language';
  import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from '@ui-sdk/svelte/slider';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  let { value = $bindable(), defaultValue, onChange, onChangeEnd, min, max, step, largeStep, minStepsBetween, orientation, marks, valueLabel, format, locale: region, thumbLabels, size, name, form, disabled, readOnly, messages: said, class: extra, 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, ...rest }: SliderProps & { onChange?: (value: Value) => void; onChangeEnd?: (value: Value) => void } & Omit<HTMLAttributes<HTMLDivElement>, keyof SliderProps | 'children'> = $props();
  const messages = $derived.by(useMessages('slider', () => said));
  const locale = $derived.by(useLocale(() => region));
  const thumbs = $derived(thumbsOf(value ?? defaultValue));
  const one = $derived(thumbs.length < 2);
  // The name of a slider with one thumb is that of its thumb.
  const names = $derived(given({ 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy }));
  const bubble = $derived(valueLabel === 'thumb' || valueLabel === 'always');
  const submit = (el: HTMLElement) => submitAs(el, sliderEntries);
</script>

<Slider
  {...rest as object}
  {...one ? {} : names}
  {...given({ defaultValue: defaultValue ?? (value === undefined ? (min ?? 0) : undefined), min, max, step, largeStep, minStepsBetweenThumbs: minStepsBetween, orientation, format, locale, name, form, disabled, readOnly })}
  bind:value={() => value as never, () => {}}
  {...inputAttrs({ size: size === 'sm' ? 'sm' : undefined })}
  data-value={valueLabel}
  onValueChange={(next: unknown) => {
    value = next as Value;
    onChange?.(next as Value);
  }}
  onValueCommit={(next: unknown) => onChangeEnd?.(next as Value)}
  class={['fs-slider', extra]}
  {@attach adoptWith(SLIDER_CSS)}
  {@attach submit}
>
  {#if valueLabel === 'text'}<SliderValue class="fs-slider-value" />{/if}
  <SliderControl class="fs-slider-control">
    <SliderTrack class="fs-slider-track">
      <SliderIndicator class="fs-slider-fill" />
      {#each sliderMarks(given({ marks, min, max })) as mark (mark.key)}
        <span class="fs-slider-mark" aria-hidden="true" style:--at={mark.at}>{#if mark.label !== undefined}<span>{mark.label}</span>{/if}</span>
      {/each}
      {#each thumbs as index (index)}
        <SliderThumb {index} class="fs-slider-thumb" {...one ? names : {}} {...given({ 'aria-label': thumbLabel(given({ thumbLabels, messages }), index, thumbs.length) })}>
          {#if bubble}<SliderValue class="fs-slider-bubble" aria-hidden="true">{#snippet children(state)}{thumbText(state.text, index)}{/snippet}</SliderValue>{/if}
        </SliderThumb>
      {/each}
    </SliderTrack>
  </SliderControl>
</Slider>
