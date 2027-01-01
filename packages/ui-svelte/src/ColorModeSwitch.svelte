<script lang="ts">
  import type { ColorMode, ColorModeSwitchProps } from '@flowact/ui';
  import { applyColorMode, COLOR_MODE_MESSAGES, colorModeItems } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { untrack } from 'svelte';
  import ToggleGroup from './ToggleGroup.svelte';

  let { value = $bindable(), defaultValue, onChange, modes, iconOnly, messages: said, target, size, ...rest }: ColorModeSwitchProps & { class?: string } = $props();
  const messages = $derived.by(useMessages('colorMode', () => said));
  let own = $state(untrack(() => defaultValue));
  const mode = $derived(value ?? own);
  $effect(() => {
    if (mode !== undefined) applyColorMode(mode, target);
  });
</script>

<ToggleGroup
  {...rest}
  {...size ? { size } : {}}
  items={colorModeItems({ modes, messages })}
  label={messages?.label ?? COLOR_MODE_MESSAGES.label}
  variant="segmented"
  iconOnly={iconOnly !== false}
  emptiable={false}
  value={[mode ?? 'system']}
  onChange={([next]) => {
    own = next as ColorMode;
    value = own;
    onChange?.(next as ColorMode);
  }}
/>
