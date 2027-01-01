<script lang="ts">
  import { connectControl, Prose, Toggle, Toolbar, type ConnectedControl } from '@flowact/ui-svelte';
  import { onMount } from 'svelte';
  import { createRichText, TOOLS, type RichText, type ToolName } from './rich-text.ts';
  import './rich-text.css';

  /** `value` is the HTML it starts with. In a Grid cell `onchange` takes each new text. Without it the editor belongs to the Field around it. */
  const { value = '', onchange }: { value?: unknown; onchange?: (html: string) => void } = $props();
  let box: HTMLElement;
  let text: HTMLElement;
  let editor = $state.raw<RichText>();
  let pressed = $state.raw<readonly ToolName[]>([]);
  let disabled = $state(false);

  onMount(() => {
    let field: ConnectedControl | undefined;
    const made = createRichText({
      el: box,
      text,
      value: String(value ?? ''),
      onChange: (html) => (onchange ? onchange(html) : field?.changed()),
      onPressed: (now) => (pressed = now),
    });
    editor = made;
    if (!onchange) field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), (disabled = off)) });
    return () => {
      field?.destroy();
      made.destroy();
    };
  });
</script>

<div class="fs-field rich-text" bind:this={box}>
  <Prose><div bind:this={text}></div></Prose>
  <!-- After the text, which a Grid focuses first. -->
  {#if editor}
    <Toolbar label="Text format" variant="plain" {disabled}>
      {#each TOOLS as tool (tool.name)}
        <Toggle size="sm" label={tool.label} pressed={pressed.includes(tool.name)} onChange={() => editor?.press(tool.name)}>
          <svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={tool.icon} /></svg>
        </Toggle>
      {/each}
    </Toolbar>
  {/if}
</div>
