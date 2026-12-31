<!-- Kept versions of a plan: what each one ends on and costs, and which one counts. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Dialog,
    Field,
    Form,
    Input,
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
  import { euros } from './orders.ts';

  const FIRST = [
    {
      id: 1,
      name: 'As agreed',
      when: 'January 4',
      end: 'February 5',
      cost: 31_200,
      tasks: 9,
    },
    {
      id: 2,
      name: 'With a crane',
      when: 'January 12',
      end: 'February 1',
      cost: 33_100,
      tasks: 10,
    },
    {
      id: 3,
      name: 'Without Saturdays',
      when: 'January 15',
      end: 'February 12',
      cost: 29_800,
      tasks: 9,
    },
  ];

  let plans = $state.raw(FIRST);
  let counts = $state(1);
  let naming = $state(false);
  const now = $derived(plans.find(({ id }) => id === counts)!);
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text role="status">{now.name} counts. It ends on {now.end}.</Text>
    <Dialog
      title="Keep the plan as it is"
      size="sm"
      open={naming}
      onOpenChange={(next: boolean) => {
        naming = next;
      }}
    >
      {#snippet trigger(props)}
        <Button {...props}>Keep this version</Button>
      {/snippet}
      <Form
        onSubmit={({ name }) => {
          plans = [
            ...plans,
            { ...now, id: plans.length + 1, name: String(name), when: 'Today' },
          ];
          naming = false;
        }}
      >
        <Stack gap={4}>
          <Field label="Name" name="name" required><Input /></Field>
          <Button type="submit" variant="primary">Keep it</Button>
        </Stack>
      </Form>
    </Dialog>
  </Stack>
  <TableScroll label="Versions of the plan">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Version</TableHead>
          <TableHead>Kept</TableHead>
          <TableHead>Ends</TableHead>
          <TableHead align="end">Tasks</TableHead>
          <TableHead align="end">Costs</TableHead>
          <TableHead align="end">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each plans as { id, name, when, end, cost, tasks } (id)}
          <TableRow>
            <TableCell>{name}</TableCell>
            <TableCell>{when}</TableCell>
            <TableCell>{end}</TableCell>
            <TableCell align="end">{tasks}</TableCell>
            <TableCell align="end">
              {euros(cost)}{#if id !== counts && cost !== now.cost}
                <Text as="span" size="sm" tone="muted">
                  {' '}({cost > now.cost ? '+' : '-'}{euros(Math.abs(cost - now.cost))})
                </Text>
              {/if}
            </TableCell>
            <TableCell align="end">
              {#if id === counts}
                <Badge tone="success">Counts</Badge>
              {:else}
                <Button
                  size="sm"
                  aria-label={`Use this one: ${name}`}
                  onPress={() => {
                    counts = id;
                  }}
                >
                  Use this one
                </Button>
              {/if}
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
