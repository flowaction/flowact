<!-- Keys for other programs: made with a name, shown once, and taken away with a question first. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertDialog,
    AlertTitle,
    Badge,
    Button,
    CopyButton,
    Dialog,
    Field,
    Form,
    Input,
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
  } from '@flowact/ui-svelte';

  const RIGHTS = [
    { value: 'Read', label: 'Read' },
    { value: 'Read and write', label: 'Read and write' },
  ];
  const FIRST = [
    { name: 'Nightly export', end: 'k31f', right: 'Read', used: 'Today' },
    { name: 'Shop', end: '9ab2', right: 'Read and write', used: '2 hours ago' },
    { name: 'Old website', end: '77c0', right: 'Read', used: 'In June' },
  ];

  let keys = $state.raw(FIRST);
  let open = $state(false);
  let made = $state<string>();
  const make = ({ name, right }: { name?: unknown; right?: unknown }) => {
    const end = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
    keys = [{ name: String(name), end, right: String(right), used: 'Never' }, ...keys];
    made = `example_only_${end}`;
    open = false;
  };
</script>

<Stack gap={4}>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text tone="muted">A key acts in your name. Give each program its own.</Text>
    <Dialog
      title="New key"
      size="sm"
      {open}
      onOpenChange={(next: boolean) => {
        open = next;
      }}
    >
      {#snippet trigger(props)}
        <Button variant="primary" {...props}>New key</Button>
      {/snippet}
      <Form onSubmit={make}>
        <Stack gap={4}>
          <Field label="What is it for?" name="name" required><Input /></Field>
          <Field label="What may it do?" name="right">
            <Select items={RIGHTS} defaultValue="Read" />
          </Field>
          <Button type="submit" variant="primary">Make the key</Button>
        </Stack>
      </Form>
    </Dialog>
  </Stack>
  {#if made}
    <Alert tone="success">
      <AlertTitle>Copy it now. You will not see it again.</AlertTitle>
      <AlertDescription>
        <Stack direction="row" gap={2} align="center" wrap>
          <code>{made}</code>
          <CopyButton value={made} size="sm" />
          <Button
            size="sm"
            onPress={() => {
              made = undefined;
            }}
          >
            I have it
          </Button>
        </Stack>
      </AlertDescription>
    </Alert>
  {/if}
  <TableScroll label="Keys">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>For</TableHead>
          <TableHead>Ends with</TableHead>
          <TableHead>May</TableHead>
          <TableHead>Last used</TableHead>
          <TableHead align="end">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each keys as key (key.end)}
          <TableRow>
            <TableCell>{key.name}</TableCell>
            <TableCell><code>{key.end}</code></TableCell>
            <TableCell>{key.right}</TableCell>
            <TableCell>
              {#if key.used === 'In June'}
                <Badge size="sm" tone="warning">In June</Badge>
              {:else}{key.used}{/if}
            </TableCell>
            <TableCell align="end">
              <AlertDialog
                title={`Take away the key of ${key.name}?`}
                description="The program stops working at once."
                tone="danger"
                onConfirm={() => {
                  keys = keys.filter((one) => one !== key);
                }}
              >
                {#snippet trigger(props)}
                  <Button
                    size="sm"
                    aria-label={`Take away the key of ${key.name}`}
                    {...props}
                  >
                    Take away
                  </Button>
                {/snippet}
              </AlertDialog>
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
