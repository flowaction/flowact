<!-- The last look before it goes out: every answer, and a way back to the one that is wrong. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Checkbox,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Heading,
    Input,
    Separator,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const PARTS = [
    {
      name: 'Who',
      fields: [
        ['name', 'Name', 'Clara Mendes'],
        ['mail', 'Email', 'clara@example.com'],
      ],
    },
    {
      name: 'Where',
      fields: [
        ['street', 'Street', 'Rua das Flores 12'],
        ['city', 'City', 'Lisbon'],
      ],
    },
    {
      name: 'When',
      fields: [
        ['day', 'Day', 'January 28'],
        ['time', 'Time', 'In the morning'],
      ],
    },
  ] as const;

  let said = $state.raw<Readonly<Record<string, string>>>(
    Object.fromEntries(
      PARTS.flatMap(({ fields }) => fields.map(([id, , text]) => [id, text]))
    )
  );
  let part = $state<string>();
  let ok = $state(false);
  const gaps = $derived(
    PARTS.some(({ fields }) => fields.some(([id]) => !said[id]!.trim()))
  );
</script>

<Card style="max-inline-size: 540px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Is this right?</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      {#each PARTS as { name, fields } (name)}
        <Stack gap={3}>
          <Stack direction="row" gap={2} align="center" justify="between">
            <Heading as="h4" size={4}>{name}</Heading>
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                part = part === name ? undefined : name;
              }}
              aria-label={part === name ? `Done with ${name}` : `Change ${name}`}
            >
              {part === name ? 'Done' : 'Change'}
            </Button>
          </Stack>
          <DataList>
            {#each fields as [id, label] (id)}
              <DataListItem>
                <DataListLabel>{label}</DataListLabel>
                <DataListValue>
                  {#if part === name}
                    <Input
                      aria-label={label}
                      size="sm"
                      value={said[id]!}
                      onChange={(text) => {
                        said = { ...said, [id]: text };
                      }}
                    />
                  {:else}{said[id] || 'Missing'}{/if}
                </DataListValue>
              </DataListItem>
            {/each}
          </DataList>
        </Stack>
        <Separator />
      {/each}
      <Checkbox
        label="Everything above is right"
        checked={ok}
        onChange={(next: boolean) => {
          ok = next;
        }}
      />
      <Button
        variant="primary"
        disabled={!ok || gaps || !!part}
        onPress={() => void toast.success('Your request is on its way')}
      >
        Send the request
      </Button>
    </Stack>
  </CardContent>
</Card>
