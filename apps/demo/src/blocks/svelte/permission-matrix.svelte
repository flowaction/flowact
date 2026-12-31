<!-- What each role may do, as boxes. Turning on a right that needs another turns on both. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Checkbox,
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

  const ROLES = ['Owner', 'Lead', 'Member', 'Guest'];
  const RIGHTS = [
    { id: 'read', name: 'See the plan' },
    { id: 'write', name: 'Change tasks', needs: 'read' },
    { id: 'people', name: 'Give work to people', needs: 'write' },
    { id: 'delete', name: 'Delete a project', needs: 'write' },
  ];
  const FIRST: Readonly<Record<string, readonly string[]>> = {
    Owner: RIGHTS.map(({ id }) => id),
    Lead: ['read', 'write', 'people'],
    Member: ['read', 'write'],
    Guest: ['read'],
  };
  const needed = (id: string): string[] => {
    const up = RIGHTS.find((one) => one.id === id)?.needs;
    return up ? [up, ...needed(up)] : [];
  };

  let may = $state.raw(FIRST);
  let saved = $state.raw(FIRST);
  const turn = (role: string, id: string, on: boolean) => {
    may = {
      ...may,
      [role]: on
        ? [...new Set([...may[role]!, id, ...needed(id)])]
        : may[role]!.filter((one) => one !== id && !needed(one).includes(id)),
    };
  };
  const count = $derived(
    ROLES.reduce(
      (sum, role) =>
        sum +
        RIGHTS.filter(({ id }) => may[role]!.includes(id) !== saved[role]!.includes(id))
          .length,
      0
    )
  );
</script>

<Stack gap={3}>
  <TableScroll label="Rights of each role">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Right</TableHead>
          {#each ROLES as role (role)}
            <TableHead align="center">{role}</TableHead>
          {/each}
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each RIGHTS as { id, name } (id)}
          <TableRow>
            <TableCell>{name}</TableCell>
            {#each ROLES as role (role)}
              <TableCell align="center">
                <Checkbox
                  aria-label={`${role}: ${name}`}
                  checked={may[role]!.includes(id)}
                  disabled={role === 'Owner'}
                  onChange={(on) => turn(role, id, on)}
                />
              </TableCell>
            {/each}
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
  <Stack direction="row" gap={2} align="center" justify="between" wrap>
    <Text tone="muted" size="sm">An owner can always do everything.</Text>
    <Stack direction="row" gap={2} align="center">
      {#if count > 0}
        <Badge tone="warning" role="status">{count} changed</Badge>
      {/if}
      <Button
        disabled={!count}
        onPress={() => {
          may = saved;
        }}
      >
        Undo
      </Button>
      <Button
        variant="primary"
        disabled={!count}
        onPress={() => {
          saved = may;
          toast.success('Rights saved');
        }}
      >
        Save
      </Button>
    </Stack>
  </Stack>
</Stack>
