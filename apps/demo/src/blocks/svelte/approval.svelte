<!-- An assistant wants to do something. You see what changes, and it waits for your word. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Stack,
    Text,
    VisuallyHidden,
  } from '@flowact/ui-svelte';

  const CHANGES = [
    ['Supplier', 'Lyon', 'Porto'],
    ['Delivery', 'January 22', 'January 18'],
    ['Price', '1,640 euros', '1,820 euros'],
  ] as const;

  let said = $state<'yes' | 'no'>();
</script>

<Card style="max-inline-size: 520px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">Order the glass from Porto?</CardTitle>
    <CardDescription>
      The assistant found an earlier delivery. Nothing is ordered yet.
    </CardDescription>
  </CardHeader>
  <CardContent>
    <DataList divided>
      {#each CHANGES as [label, from, to] (label)}
        <DataListItem>
          <DataListLabel>{label}</DataListLabel>
          <DataListValue>
            <Stack direction="row" gap={2} wrap>
              <Text as="s" tone="muted">
                <VisuallyHidden>Was{' '}</VisuallyHidden>{from}
              </Text>
              <Text weight="medium">
                <VisuallyHidden>Becomes{' '}</VisuallyHidden>{to}
              </Text>
            </Stack>
          </DataListValue>
        </DataListItem>
      {/each}
    </DataList>
  </CardContent>
  <CardFooter role="status" style="gap: 8px">
    {#if said}
      <Badge tone={said === 'yes' ? 'success' : 'info'}>
        {said === 'yes' ? 'Ordered' : 'Not ordered'}
      </Badge>
      <Button
        variant="ghost"
        onPress={() => {
          said = undefined;
        }}
      >
        Ask me again
      </Button>
    {:else}
      <Button
        variant="primary"
        onPress={() => {
          said = 'yes';
        }}
      >
        Order it
      </Button>
      <Button
        onPress={() => {
          said = 'no';
        }}
      >
        Keep Lyon
      </Button>
    {/if}
  </CardFooter>
</Card>
