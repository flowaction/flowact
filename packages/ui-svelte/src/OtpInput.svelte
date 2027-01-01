<script lang="ts">
  import type { OtpInputProps } from '@flowact/ui';
  import { adoptWith, inputAttrs, OTP_INPUT_CSS, otpChar, otpGroups, submitFilled } from '@flowact/ui/internal';
  import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from '@ui-sdk/svelte/otp-input';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  // `id` and `aria-*` go to the input over the boxes, the rest to the element around them.
  let { value = $bindable(), defaultValue, onChange, onComplete, length, groups, separator, pattern, masked, placeholder, size, autoComplete, name, form, required, disabled, readOnly, invalid, class: extra, ...rest }: OtpInputProps & { onChange?: (value: string) => void; onComplete?: (value: string) => void } & Omit<HTMLAttributes<HTMLDivElement>, keyof OtpInputProps | 'children'> = $props();
  const boxes = $derived(otpGroups(given({ length, groups })));
  const look = $derived(given({ masked, placeholder }));
</script>

<OTPInput
  {...rest as object}
  {...inputAttrs({ size, invalid })}
  {...given({ defaultValue, pattern, autoComplete, name, form, required, disabled, readOnly })}
  bind:value={() => value as string, () => {}}
  maxLength={boxes.flat().length}
  onValueChange={(next: string) => {
    value = next;
    onChange?.(next);
  }}
  onValueCommit={(next: string) => onComplete?.(next)}
  class={['fs-otp', extra]}
  {@attach adoptWith(OTP_INPUT_CSS)}
  {@attach submitFilled}
>
  {#each boxes as group, at (at)}
    {#if at > 0}{#if separator}<OTPInputSeparator class="fs-otp-sep" aria-hidden="true">{separator}</OTPInputSeparator>{:else}<OTPInputSeparator class="fs-otp-sep" aria-hidden="true" />{/if}{/if}
    <OTPInputGroup class="fs-otp-group">
      {#each group as index (index)}
        <OTPInputSlot {index} class="fs-field fs-otp-box">{#snippet children(state)}{otpChar(look, state.char)}{/snippet}</OTPInputSlot>
      {/each}
    </OTPInputGroup>
  {/each}
</OTPInput>
