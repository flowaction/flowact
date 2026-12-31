/** Your own name, how the app looks to you, and the way out. */
import { Avatar, Button, DropdownMenu, type MenuEntry, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

export default function UserMenu() {
  const [status, setStatus] = useState<'online' | 'away'>('online');
  const items: readonly MenuEntry[] = [
    { type: 'group', label: 'hana@garden.example', items: [{ value: 'Profile', label: 'Profile' }, { value: 'Settings', label: 'Settings', shortcut: 'mod+comma' }] },
    { type: 'separator' },
    { type: 'checkbox', label: 'Show me as away', checked: status === 'away', onCheckedChange: (away) => setStatus(away ? 'away' : 'online') },
    { type: 'separator' },
    { value: 'Signed out', label: 'Sign out', tone: 'danger' },
  ];
  return (
    <Stack direction="row" gap={3} align="center" justify="between">
      <Text weight="medium">Garden Works</Text>
      <DropdownMenu align="end" items={items} onSelect={(value) => void toast(value)} trigger={<Button variant="ghost" size="lg"><Avatar name="Hana Seo" size="sm" status={status} decorative />Hana Seo</Button>} />
    </Stack>
  );
}
