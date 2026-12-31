<!-- The menus of an editor: every command by name, with its keys, its state, and what is not possible. -->
<script lang="ts">
  import { Menubar, Stack, Text, Textarea } from '@flowact/ui-svelte';

  const START = 'Order the glass.\nSet it in.';

  let text = $state.raw(START);
  let past = $state.raw<readonly string[]>([]);
  let wide = $state(false);
  let size = $state('14');
  const change = (next: string) => {
    past = [...past, text];
    text = next;
  };
  const act = (what: string) => {
    if (what === 'new') change('');
    if (what === 'undo') {
      text = past.at(-1)!;
      past = past.slice(0, -1);
    }
    if (what === 'date') change(`${text}\nJanuary 19, 2027`);
    if (what === 'list')
      change(
        text
          .split('\n')
          .map((line, i) => `${i + 1}. ${line}`)
          .join('\n')
      );
  };
  const menus = $derived([
    {
      label: 'File',
      items: [
        { value: 'new', label: 'New' },
        { value: 'print', label: 'Print', onSelect: () => print() },
      ],
    },
    {
      label: 'Edit',
      items: [{ value: 'undo', label: 'Undo', disabled: !past.length }],
    },
    {
      label: 'Insert',
      items: [
        { value: 'date', label: 'Today' },
        { value: 'list', label: 'Numbers before the lines', disabled: !text },
      ],
    },
    {
      label: 'View',
      items: [
        {
          type: 'checkbox' as const,
          label: 'Wide lines',
          checked: wide,
          onCheckedChange: (next: boolean) => {
            wide = next;
          },
        },
        { type: 'separator' as const },
        {
          type: 'radio' as const,
          value: size,
          onChange: (next: string) => {
            size = next;
          },
          options: [
            { value: '14', label: 'Small letters' },
            { value: '18', label: 'Large letters' },
          ],
        },
      ],
    },
  ]);
</script>

<Stack gap={3}>
  <Menubar label="Note" {menus} onSelect={act} />
  <Textarea
    aria-label="Note"
    rows={6}
    value={text}
    onChange={change}
    style="inline-size: 100%; max-inline-size: {wide
      ? 'none'
      : 520}; margin-inline: auto; font-size: {Number(size)}px"
  />
  <Text role="status" size="sm" tone="muted">
    {text ? text.split('\n').length : 0} lines
  </Text>
</Stack>
