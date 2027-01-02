<script setup lang="ts">
import { Toggle, Toolbar, ToolbarButton, ToolbarInput, ToolbarLink } from '@flowact/ui-vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { createPdf, ICONS, isWide, LOADING, type Pdf } from './pdf.ts';
import './pdf.css';

/** `src` is an address or the bytes of the file, and `worker` the address of the library's worker on your server. Give it a `key` to show another file. */
const props = defineProps<{ label: string; src: string | Uint8Array; worker: string; files?: string; page?: number; fileName?: string }>();
const el = useTemplateRef<HTMLElement>('el');
const view = useTemplateRef<HTMLDivElement>('view');
const thumbs = useTemplateRef<HTMLElement>('thumbs');
const state = shallowRef(LOADING);
const pictures = ref(isWide());
const typed = ref<string>();
let pdf: Pdf | undefined;

onMounted(() => {
  const { src, worker, files, page } = props;
  pdf = createPdf({ el: el.value!, view: view.value!, thumbs: thumbs.value!, src, worker, ...(files && { files }), ...(page && { page }), onState: (now) => (state.value = now) });
});
onBeforeUnmount(() => pdf?.destroy());

const pageKey = (event: KeyboardEvent) => {
  if (event.key !== 'Enter') return;
  pdf?.go(Number(typed.value));
  typed.value = undefined;
};
const before = computed(() => [
  { icon: ICONS.up, text: 'Previous page', off: state.value.page <= 1, run: () => pdf?.go(state.value.page - 1) },
  { icon: ICONS.down, text: 'Next page', off: state.value.page >= state.value.pages, run: () => pdf?.go(state.value.page + 1) },
]);
const text = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <div ref="el" class="pdf" role="group" :aria-label="label">
    <Toolbar :label="`Tools for ${label}`" variant="plain" class="pdf-tools">
      <Toggle v-model="pictures" label="Pictures of the pages" title="Pictures of the pages"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.thumbs" /></svg></Toggle>
      <ToolbarButton v-for="one in before" :key="one.text" :label="one.text" :title="one.text" :aria-disabled="one.off" @press="one.run"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="one.icon" /></svg></ToolbarButton>
      <ToolbarInput label="Page" inputmode="numeric" :value="typed ?? String(state.page)" @input="typed = text($event)" @blur="typed = undefined" @keydown="pageKey" />
      <span>of {{ state.pages }}</span>
      <ToolbarButton label="Zoom out" title="Zoom out" @press="pdf?.zoom('out')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.out" /></svg></ToolbarButton>
      <span>{{ state.zoom }}%</span>
      <ToolbarButton label="Zoom in" title="Zoom in" @press="pdf?.zoom('in')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.in" /></svg></ToolbarButton>
      <ToolbarButton label="Fit the width" title="Fit the width" @press="pdf?.zoom('width')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.width" /></svg></ToolbarButton>
      <ToolbarInput label="Find in the document" type="search" placeholder="Find" @input="pdf?.find(text($event))" @keydown.enter="pdf?.find(undefined, $event.shiftKey)" />
      <ToolbarButton label="Previous match" title="Previous match" @press="pdf?.find(undefined, true)"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.back" /></svg></ToolbarButton>
      <ToolbarButton label="Next match" title="Next match" @press="pdf?.find()"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.next" /></svg></ToolbarButton>
      <span role="status">{{ state.found }}</span>
      <ToolbarLink :href="state.href" :download="fileName ?? 'document.pdf'" aria-label="Download" title="Download"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.save" /></svg></ToolbarLink>
    </Toolbar>
    <div class="pdf-problem" role="status">{{ state.problem }}</div>
    <div class="pdf-body">
      <div ref="thumbs" class="pdf-thumbs" role="group" aria-label="Pages" :hidden="!pictures" />
      <div class="pdf-frame"><div ref="view" class="pdf-view" role="region" :aria-label="`Pages of ${label}`" tabindex="0"><div class="pdfViewer" /></div></div>
    </div>
  </div>
</template>
