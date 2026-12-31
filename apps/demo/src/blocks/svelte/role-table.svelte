<!-- The people of a workspace: change a role in the row, invite again, or take someone out. The last owner stays. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    DropdownMenu,
    SearchInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const FIRST = [
    { name: 'Hana Seo', mail: 'hana@example.com', role: 'owner', seen: 'Now' },
    { name: 'Ola Berg', mail: 'ola@example.com', role: 'lead', seen: 'Yesterday' },
    {
      name: 'Kenji Arai',
      mail: 'kenji@example.com',
      role: 'member',
      seen: '3 days ago',
    },
    { name: 'Ines Moreau', mail: 'ines@example.com', role: 'member', seen: '' },
  ];
  const ROLES = [
    { value: 'owner', label: 'Owner' },
    { value: 'lead', label: 'Lead' },
    { value: 'member', label: 'Member' },
  ];

  let people = $state.raw(FIRST);
  let word = $state('');
  const owners = $derived(people.filter(({ role }) => role === 'owner').length);
  const shown = $derived(
    people.filter(({ name, mail }) =>
      `${name} ${mail}`.toLowerCase().includes(word.trim().toLowerCase())
    )
  );
  const remove = (name: string) => {
    const peopleBefore = people;
    people = peopleBefore.filter((one) => one.name !== name);
    toast(`${name} is out`, {
      action: {
        label: 'Undo',
        onPress: () => {
          people = peopleBefore;
        },
      },
    });
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="center" wrap>
    <div style="inline-size: 240px">
      <SearchInput
        aria-label="Search people"
        placeholder="Name or email"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
    </div>
    <Text tone="muted" size="sm" role="status">{shown.length} of {people.length}</Text>
  </Stack>
  <TableScroll label="People">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Person</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Last here</TableHead>
          <TableHead align="end">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each shown as { name, mail, role, seen } (name)}
          {@const last = role === 'owner' && owners === 1}
          <TableRow>
            <TableCell>
              <Stack direction="row" gap={3} align="center">
                <Avatar {name} size="sm" decorative />
                <Stack gap={0}>{name}<Text size="sm" tone="muted">{mail}</Text></Stack>
              </Stack>
            </TableCell>
            <TableCell>
              <Select
                aria-label={`Role of ${name}`}
                size="sm"
                items={ROLES}
                disabled={last}
                value={role}
                onChange={(next) => {
                  if (next)
                    people = people.map((one) =>
                      one.name === name ? { ...one, role: next } : one
                    );
                }}
              />
            </TableCell>
            <TableCell>
              {#if seen}{seen}{:else}
                <Badge size="sm" tone="warning">Invited</Badge>
              {/if}
            </TableCell>
            <TableCell align="end">
              <DropdownMenu
                align="end"
                items={[
                  ...(seen ? [] : [{ value: 'again', label: 'Invite again' }]),
                  { value: 'out', label: 'Take out', tone: 'danger', disabled: last },
                ]}
                onSelect={(what) =>
                  what === 'out'
                    ? remove(name)
                    : void toast.success(`${mail} has a new invitation`)}
              >
                {#snippet trigger(props)}
                  <Button size="sm" aria-label={`More for ${name}`} {...props}>
                    More
                  </Button>
                {/snippet}
              </DropdownMenu>
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
