<script setup lang="ts">
import { Button, connectControl, type ConnectedControl } from '@flowact/ui-vue';
import { onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { createSignature, EMPTY, type Signature } from './signature.ts';
import './signature.css';

/** Goes in a Field. `value` is the SVG it starts with. */
const { value = '' } = defineProps<{ value?: string }>();
const el = useTemplateRef<HTMLElement>('el');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const state = shallowRef(EMPTY);
const off = ref(false);
let signature: Signature | undefined;
let field: ConnectedControl | undefined;

onMounted(() => {
  const made = createSignature({ el: el.value!, canvas: canvas.value!, value, onState: (now) => (state.value = now), onChange: () => field?.changed() });
  signature = made;
  field = connectControl({ ...made, setDisabled: (now) => (made.setDisabled(now), (off.value = now)) });
});
onBeforeUnmount(() => {
  field?.destroy();
  signature?.destroy();
});
</script>

<template>
  <div ref="el" class="signature" :data-off="off || undefined">
    <div class="signature-pad">
      <canvas ref="canvas" role="img" aria-label="Box to draw in" />
      <img v-if="state.image" :src="state.image" alt="">
    </div>
    <!-- `form` is empty, so it belongs to no form: what is sent is the signature. -->
    <input class="fs-field fs-input" role="textbox" form="" data-draft="" placeholder="Or type your name" autocomplete="name" maxlength="80" :disabled="off" :value="state.name" @input="signature?.type(($event.target as HTMLInputElement).value)">
    <div class="signature-row">
      <span role="status">{{ state.text }}</span>
      <Button size="sm" :disabled="off" :aria-disabled="state.strokes === 0" @press="signature?.undo()">Undo stroke</Button>
      <Button size="sm" :disabled="off" :aria-disabled="state.text === EMPTY.text" @press="signature?.clear()">Clear</Button>
    </div>
    <p class="signature-law">This is a picture of a name. It is not an electronic signature in law and does not prove who signed.</p>
  </div>
</template>
