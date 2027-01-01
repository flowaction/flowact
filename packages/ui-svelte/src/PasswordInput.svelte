<script lang="ts">
  import type { PasswordInputProps } from '@flowact/ui';
  import { adoptWith, INNER_BUTTON, INPUT_CLASS, INPUT_GROUP_CSS, inputAttrs, mountEye, PASSWORD_INPUT_MESSAGES } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { PasswordInput, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/svelte/password-input';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  // The class goes to the box. A placeholder, an id and the other native attributes go to the input.
  let {
    size,
    invalid,
    value = $bindable(),
    defaultValue,
    onChange,
    visible = $bindable(),
    defaultVisible,
    onVisibleChange,
    name,
    autoComplete,
    required,
    disabled,
    readOnly,
    messages: said,
    class: extra,
    ...rest
  }: PasswordInputProps & { onChange?: (value: string) => void; onVisibleChange?: (visible: boolean) => void } & Omit<HTMLInputAttributes, keyof PasswordInputProps | 'onchange'> = $props();
  const messages = $derived.by(useMessages('passwordInput', () => said));
</script>

<PasswordInput
  {...given({ defaultValue, defaultVisible, name, required, disabled, readOnly })}
  bind:value={() => value as string, () => {}}
  bind:visible={() => visible as boolean, () => {}}
  {...inputAttrs({ size })}
  autoComplete={autoComplete ?? 'current-password'}
  onValueChange={(next: string) => {
    value = next;
    onChange?.(next);
  }}
  onVisibleChange={(next: boolean) => {
    visible = next;
    onVisibleChange?.(next);
  }}
  class={[INPUT_CLASS.group, 'fs-password', extra]}
  {@attach adoptWith(INPUT_GROUP_CSS)}
>
  <PasswordInputControl {...rest as object} {...inputAttrs({ invalid })} class={INPUT_CLASS.bare} />
  <PasswordInputToggle {...INNER_BUTTON} class={INPUT_CLASS.button} aria-label={messages?.show ?? PASSWORD_INPUT_MESSAGES.show}>
    <span class="fs-select-chev" {@attach mountEye}></span>
  </PasswordInputToggle>
</PasswordInput>
