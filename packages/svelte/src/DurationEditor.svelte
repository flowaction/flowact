<!-- Svelte wrapper over the framework-free duration editor. Binding, `onChange`, and recreation as in `TimeEditor`. -->
<script lang="ts">
  import { createDurationEditor, type DurationEditor as DurationEngine, type DurationEditorOptions } from '@flowact/time-editor';
  import { byValue, editorHost } from './TimeEditor.svelte';
  import { CREATE, type DurationEditorProps } from './time-editor.ts';
  import { useInLanguage } from './language.ts';
  import { defined } from './options.ts';

  let { value = $bindable(), ...props }: DurationEditorProps = $props();
  const filled = useInLanguage('timeEditor', () => props);
  const editor = editorHost<DurationEditorOptions['value'], DurationEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.duration.map((k) => (filled as Record<string, unknown>)[k]),
    (host, v, onChange) => createDurationEditor(host, { ...(defined(filled as Record<string, unknown>, CREATE.duration) as unknown as DurationEditorOptions), value: v, onChange }),
    byValue,
  );

  export function engine(): DurationEngine | null {
    return editor.engine();
  }
</script>

<span {@attach editor.attach}></span>
