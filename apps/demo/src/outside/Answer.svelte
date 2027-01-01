<script lang="ts">
  import { Prose } from '@flowact/ui-svelte';
  import { drawAnswer } from './answer.ts';
  import './answer.css';

  const { text, done }: { text: string; done: boolean } = $props();
  /** Runs again when one of the two changes. */
  const draw = (el: HTMLElement) => drawAnswer(el, text, done);
</script>

<Prose {@attach draw} />
