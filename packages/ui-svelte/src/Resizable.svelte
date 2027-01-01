<!-- Panels a person resizes: `ResizablePanel`, `ResizableHandle`, `ResizablePanel`. It fills its box. -->
<script lang="ts">
  import type { ResizableProps } from '@flowact/ui';
  import { adoptWith, RESIZABLE_CLASS, RESIZABLE_STYLE } from '@flowact/ui/internal';
  import { Resizable } from '@ui-sdk/svelte/resizable';
  import type { Snippet } from 'svelte';

  let { sizes = $bindable(), defaultSizes, onSizesChange, onSizesChangeEnd, orientation, disabled, step, largeStep, autoSaveId, class: extra, children, ...rest }: ResizableProps & { class?: string; children?: Snippet } = $props();
</script>

<Resizable
  {...rest}
  {...{ defaultLayout: defaultSizes, orientation, disabled, step, largeStep, autoSaveId } as object}
  bind:layout={() => sizes as number[], () => {}}
  onLayoutChange={(next: number[]) => {
    sizes = next;
    onSizesChange?.(next);
  }}
  onLayoutCommit={(next: number[]) => onSizesChangeEnd?.(next)}
  class={[RESIZABLE_CLASS.root, extra]}
  {@attach adoptWith(...RESIZABLE_STYLE)}
>
  {@render children?.()}
</Resizable>
