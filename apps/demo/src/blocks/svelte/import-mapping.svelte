<!-- Match the columns of a file to your fields, and see the first rows as they will arrive. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    toast,
  } from '@flowact/ui-svelte';

  const FILE = [
    { head: 'Client', rows: ['Clara Mendes', 'Tomas Berg', 'Priya Nair'] },
    {
      head: 'E-mail address',
      rows: ['clara@example.com', 'tomas@example.com', 'priya.example.com'],
    },
    { head: 'Since', rows: ['2024-03-01', '2025-11-20', '2026-06-08'] },
    { head: 'Internal no.', rows: ['4410', '4411', '4412'] },
  ];
  const FIELDS = [
    { value: 'name', label: 'Name' },
    { value: 'mail', label: 'Email' },
    { value: 'since', label: 'Customer since' },
  ];
  const NEEDED = ['name', 'mail'];
  const SKIP = { value: '', label: 'Leave it out' };
  const wrong = (field: string, text: string) =>
    field === 'mail' && !text.includes('@');

  let to = $state.raw<Readonly<Record<string, string>>>({
    Client: 'name',
    'E-mail address': '',
    Since: 'since',
  });
  const missing = $derived(
    FIELDS.filter(
      ({ value }) => NEEDED.includes(value) && !Object.values(to).includes(value)
    )
  );
  const used = $derived(FILE.filter(({ head }) => to[head]));
  const bad = $derived(
    FILE.flatMap(({ head, rows }) => rows.filter((text) => wrong(to[head] ?? '', text)))
      .length
  );
</script>

<Stack gap={4}>
  <TableScroll label="Columns of customers.csv">
    <Table size="sm" style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>In the file</TableHead>
          <TableHead>For example</TableHead>
          <TableHead>Goes to</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each FILE as { head, rows } (head)}
          <TableRow>
            <TableCell><strong>{head}</strong></TableCell>
            <TableCell>{rows[0]}</TableCell>
            <TableCell>
              <Select
                aria-label={`${head} goes to`}
                size="sm"
                items={[
                  SKIP,
                  ...FIELDS.map((one) => ({
                    ...one,
                    disabled:
                      to[head] !== one.value && Object.values(to).includes(one.value),
                  })),
                ]}
                value={to[head] ?? ''}
                onChange={(next) => {
                  to = { ...to, [head]: next ?? '' };
                }}
              />
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
  {#if missing.length > 0}
    <Alert tone="warning">
      <AlertTitle>
        {missing.map(({ label }) => label).join(' and ')} has no column yet
      </AlertTitle>
      <AlertDescription>Choose the column of the file it comes from.</AlertDescription>
    </Alert>
  {:else if bad > 0}
    <Alert>
      <AlertTitle>{bad} row stays behind</AlertTitle>
      <AlertDescription>An email without an @ cannot be read.</AlertDescription>
    </Alert>
  {/if}
  {#if used.length > 0}
    <TableScroll label="How it will arrive">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            {#each used as { head } (head)}
              <TableHead>
                {FIELDS.find(({ value }) => value === to[head])!.label}
              </TableHead>
            {/each}
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each FILE[0]!.rows as _, i (i)}
            <TableRow>
              {#each used as { head, rows } (head)}
                <TableCell>
                  {rows[i]}
                  {#if wrong(to[head]!, rows[i]!)}
                    <Badge size="sm" tone="danger">No @</Badge>
                  {/if}
                </TableCell>
              {/each}
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableScroll>
  {/if}
  <Stack direction="row" justify="end">
    <Button
      variant="primary"
      disabled={missing.length > 0}
      onPress={() =>
        void toast.success(`${FILE[0]!.rows.length - bad} customers added`)}
    >
      Add {FILE[0]!.rows.length - bad} customers
    </Button>
  </Stack>
</Stack>
