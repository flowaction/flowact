<!-- Your own name, how the app looks to you, and the way out. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    DropdownMenu,
    type MenuEntry,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  let status = $state<'online' | 'away'>('online');
  const items: readonly MenuEntry[] = $derived([
    {
      type: 'group',
      label: 'hana@garden.example',
      items: [
        { value: 'Profile', label: 'Profile' },
        { value: 'Settings', label: 'Settings', shortcut: 'mod+comma' },
      ],
    },
    { type: 'separator' },
    {
      type: 'checkbox',
      label: 'Show me as away',
      checked: status === 'away',
      onCheckedChange: (away) => {
        status = away ? 'away' : 'online';
      },
    },
    { type: 'separator' },
    { value: 'Signed out', label: 'Sign out', tone: 'danger' },
  ]);
</script>

<Stack direction="row" gap={3} align="center" justify="between">
  <Text weight="medium">Garden Works</Text>
  <DropdownMenu align="end" {items} onSelect={(value) => void toast(value)}>
    {#snippet trigger(props)}
      <Button variant="ghost" size="lg" {...props}>
        <Avatar name="Hana Seo" size="sm" {status} decorative />Hana Seo
      </Button>
    {/snippet}
  </DropdownMenu>
</Stack>
