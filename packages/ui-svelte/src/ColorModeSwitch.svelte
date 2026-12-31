<script lang="ts">
  import { applyColorMode, COLOR_MODE_MESSAGES, colorModeItems, type ColorMode, type ColorModeSwitchProps } from '@flowact/ui';
  import { untrack } from 'svelte';
  import ToggleGroup from './ToggleGroup.svelte';

  let { value = $bindable(), defaultValue, onChange, modes, iconOnly, messages, target, size, ...rest }: ColorModeSwitchProps & { class?: string } = $props();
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
