<script lang="ts">
  import { mountChevron, type ColorPickerProps } from '@flowact/ui';
  import { adoptWith, COLOR_PICKER_CSS, COLOR_PICKER_MESSAGES, colorFormat, INNER_BUTTON, inputAttrs, mountClear, mountColor, mountPipette, NO_COLOR, swatchList, type ColorHandle } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { ColorPicker, ColorPickerArea, ColorPickerAreaThumb, ColorPickerEyeDropper, ColorPickerInput, ColorPickerSlider, ColorPickerSliderThumb, ColorPickerSwatch, ColorPickerSwatches, ColorPickerSwatchItem } from '@ui-sdk/svelte/color-picker';
  import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/svelte/popover';
  import { untrack } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  let { value = $bindable(), defaultValue = null, onChange, onChangeEnd, format, alpha, swatches, inline, clearable, eyeDropper = true, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, class: extra, ...rest }: ColorPickerProps & { onChange?: (value: string | null) => void; onChangeEnd?: (value: string | null) => void } & Omit<HTMLAttributes<HTMLDivElement>, keyof ColorPickerProps | 'children'> = $props();
  const messages = $derived.by(useMessages('colorPicker', () => said));
  let kept = $state<string | null>(untrack(() => defaultValue));
  const current = $derived(value === undefined ? kept : value);
  const words = $derived({ ...COLOR_PICKER_MESSAGES, ...messages });
  const none = $derived(current === null && 'is-none');
  const text = $derived(current ?? placeholder ?? words.placeholder);
  const channels = $derived<readonly ('hue' | 'alpha')[]>(alpha ? ['hue', 'alpha'] : ['hue']);
  const put = (next: string | null) => {
    kept = next;
    value = next;
    onChange?.(next);
  };
  const read = () => ({ value: current, required: required === true, disabled: disabled === true, form });
  let handle: ColorHandle | undefined;
  // Untracked: an attachment that read the value would mount again on each change.
  const mount = (el: HTMLElement) =>
    untrack(() => {
      const own = (handle = mountColor(el, read, () => put(defaultValue)));
      return () => own.stop();
    });
  $effect(() => {
    read();
    untrack(() => handle?.update());
  });
</script>

{#snippet parts()}
  <ColorPickerArea class="fs-color-area"><ColorPickerAreaThumb class="fs-color-thumb" aria-label={words.area} /></ColorPickerArea>
  {#each channels as channel (channel)}
    <ColorPickerSlider {channel} class="fs-color-track"><ColorPickerSliderThumb class="fs-color-thumb" aria-label={words[channel]} /></ColorPickerSlider>
  {/each}
  <div class="fs-color-row">
    <ColorPickerInput class="fs-field fs-input" data-size="sm" aria-label={words.text} />
    {#if eyeDropper}<ColorPickerEyeDropper class="fs-btn" data-variant="outline" data-size="sm" data-icon="" aria-label={words.eyeDropper}><span class="fs-select-chev" {@attach mountPipette}></span></ColorPickerEyeDropper>{/if}
  </div>
  {#if swatches?.length}
    <ColorPickerSwatches class="fs-color-swatches" aria-label={words.swatches}>
      {#each swatchList(swatches) as one (one.value)}<ColorPickerSwatchItem value={one.value} aria-label={one.label} class="fs-color-swatch" />{/each}
    </ColorPickerSwatches>
  {/if}
{/snippet}

<ColorPicker
  {...rest as object}
  {...given({ name, form, disabled, readOnly, required })}
  value={current ?? NO_COLOR}
  space="hsv"
  format={colorFormat(format)}
  onValueChange={(next: string, { reason }: { reason: string }) => void (reason !== 'reset' && put(next))}
  onValueCommit={(next: string) => onChangeEnd?.(next)}
  class={['fs-color', extra]}
  {@attach adoptWith(COLOR_PICKER_CSS)}
  {@attach mount}
>
  {#snippet children(state)}
    {#if inline}
      <div class={['fs-color-panel', none]}>{@render parts()}</div>
    {:else}
      <Popover>
        <div class="fs-field fs-color-field" {...inputAttrs({ size, invalid })}>
          <PopoverTrigger class="fs-color-open" disabled={state.disabled} aria-label={`${words.color}: ${text}`}><ColorPickerSwatch class={['fs-color-chip', none]} aria-hidden="true" /><span class={[none && 'fs-color-none']}>{text}</span></PopoverTrigger>
          {#if clearable && !none && !state.disabled && !state.readOnly}
            <button type="button" {...INNER_BUTTON} class="fs-btn" aria-label={words.clear} onclick={() => (put(null), onChangeEnd?.(null))}><span class="fs-select-chev" {@attach mountClear}></span></button>
          {/if}
          <span class="fs-select-chev" {@attach mountChevron}></span>
        </div>
        <PopoverContent class={['fs-pop fs-color-panel', none]} align="start" sideOffset={6} aria-label={words.color}>{@render parts()}</PopoverContent>
      </Popover>
    {/if}
  {/snippet}
</ColorPicker>
