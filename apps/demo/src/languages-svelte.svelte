<!-- Two languages side by side, Svelte. -->
<script lang="ts">
  import { Language } from '@flowact/svelte';
  import { Select } from '@flowact/ui-svelte';
  import { english, ko, korean } from './languages-setup.ts';
  import Views from './languages-views.svelte';
</script>

<main class="ui-basics">
  <Language pack={ko} id="ko"><Views side={korean} /></Language>
  <section id="en"><Views side={english} /></section>
  <Language pack={ko}><Select id="own" items={korean.items} messages={{ placeholder: '상태 선택' }} aria={{ 'aria-label': korean.words.status }} /></Language>
</main>
