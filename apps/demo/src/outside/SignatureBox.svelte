<script lang="ts">
  import { Button, connectControl } from '@flowact/ui-svelte';
  import { onMount } from 'svelte';
  import { createSignature, EMPTY, type Signature } from './signature.ts';
  import './signature.css';

  /** Goes in a Field. `value` is the SVG it starts with. */
  const { value = '' }: { value?: string } = $props();
  let el: HTMLElement;
  let canvas: HTMLCanvasElement;
  let signature: Signature | undefined;
  let now = $state.raw(EMPTY);
  let off = $state(false);

  onMount(() => {
    const made = createSignature({ el, canvas, value, onState: (next) => (now = next), onChange: () => field.changed() });
    const field = connectControl({ ...made, setDisabled: (next) => (made.setDisabled(next), (off = next)) });
    signature = made;
    return () => {
      field.destroy();
      made.destroy();
    };
  });
</script>

<div class="signature" bind:this={el} data-off={off || undefined}>
  <div class="signature-pad">
    <!-- Nothing takes focus in it: it is a picture to a screen reader, which has the field for the name. -->
    <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
    <canvas bind:this={canvas} role="img" aria-label="Box to draw in"></canvas>
    {#if now.image}<img src={now.image} alt="" />{/if}
  </div>
  <!-- `form` is empty, so it belongs to no form: what is sent is the signature. -->
  <!-- svelte-ignore a11y_no_redundant_roles -->
  <input class="fs-field fs-input" role="textbox" form="" data-draft="" placeholder="Or type your name" autocomplete="name" maxlength="80" disabled={off} value={now.name} oninput={(event) => signature?.type(event.currentTarget.value)} />
  <div class="signature-row">
    <span role="status">{now.text}</span>
    <Button size="sm" disabled={off} aria-disabled={now.strokes === 0} onPress={() => signature?.undo()}>Undo stroke</Button>
    <Button size="sm" disabled={off} aria-disabled={now.text === EMPTY.text} onPress={() => signature?.clear()}>Clear</Button>
  </div>
  <p class="signature-law">This is a picture of a name. It is not an electronic signature in law and does not prove who signed.</p>
</div>
