<script setup lang="ts">
import { connectControl, Prose, Toggle, Toolbar, type ConnectedControl } from '@flowact/ui-vue';
import { onBeforeUnmount, onMounted, ref, shallowRef, useAttrs, useTemplateRef, watchEffect } from 'vue';
import { createRichText, TOOLS, type RichText, type ToolName } from './rich-text.ts';
import './rich-text.css';

/** `value` is the HTML it starts with. A Grid gives its cell editor a `column`, and takes each new text from `change`. Without it the editor belongs to the Field around it. */
const props = defineProps<{ value?: string | null; column?: object }>();
const emit = defineEmits<{ change: [html: string] }>();
defineOptions({ inheritAttrs: false });
const attrs = useAttrs();

const box = useTemplateRef<HTMLElement>('box');
const text = useTemplateRef<HTMLElement>('text');
const editor = shallowRef<RichText>();
const pressed = ref<readonly ToolName[]>([]);
const disabled = ref(false);
let field: ConnectedControl | undefined;

onMounted(() => {
  const made = createRichText({
    el: box.value!,
    text: text.value!,
    value: props.value ?? '',
    onChange: (html) => (props.column ? emit('change', html) : field?.changed()),
    onPressed: (now) => (pressed.value = now),
  });
  editor.value = made;
  if (!props.column) field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), (disabled.value = off)) });
});
/** The name and the states a Grid gives come as attributes. */
watchEffect(() => editor.value?.aria(Object.fromEntries(Object.entries(attrs).filter(([name]) => name.startsWith('aria-'))) as Record<string, string>));
onBeforeUnmount(() => {
  field?.destroy();
  editor.value?.destroy();
});
</script>

<template>
  <div ref="box" class="fs-field rich-text">
    <Prose><div ref="text" /></Prose>
    <Toolbar label="Text format" variant="plain" :disabled="disabled">
      <Toggle v-for="tool in TOOLS" :key="tool.name" size="sm" :label="tool.label" :model-value="pressed.includes(tool.name)" @update:model-value="editor?.press(tool.name)">
        <svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="tool.icon" /></svg>
      </Toggle>
    </Toolbar>
  </div>
</template>
