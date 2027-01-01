<!-- Svelte wrapper over the framework-free recurrence editor. Binding, `onChange`, and recreation as in `TimeEditor`. -->
<script lang="ts">
  import { createRecurrenceEditor, type RecurrenceEditor as RecurrenceEngine, type RecurrenceValue } from '@flowact/time-editor';
  import { byValue, editorHost } from './TimeEditor.svelte';
  import { useInLanguage } from './language.ts';
  import { defined } from './options.ts';
  import { CREATE, type RecurrenceEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: RecurrenceEditorProps = $props();
  const filled = useInLanguage('timeEditor', () => props);
  const editor = editorHost<RecurrenceValue, RecurrenceEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.recurrence.map((k) => filled[k]),
    (host, v, onChange) => createRecurrenceEditor(host, { ...defined(filled, CREATE.recurrence), value: v, onChange }),
    byValue,
  );

  export function engine(): RecurrenceEngine | null {
    return editor.engine();
  }
</script>

<div {@attach editor.attach}></div>
