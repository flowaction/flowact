<!-- What somebody agrees to, one by one: what has to be, and what is up to them. -->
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
    Checkbox,
    Collapsible,
    Stack,
    Switch,
    Text,
  } from '@flowact/ui-svelte';

  const ASKS = [
    {
      id: 'run',
      name: 'To do the work',
      text: 'Your name, address, and the plan of the house.',
      must: true,
    },
    {
      id: 'photo',
      name: 'To show photos',
      text: 'Pictures of the work on our site, without your name.',
      must: false,
    },
    {
      id: 'news',
      name: 'To write to you',
      text: 'Four letters a year. You can stop them in each one.',
      must: false,
    },
  ];

  let yes = $state.raw<readonly string[]>(['run']);
  let read = $state(false);
  let done = $state(false);
  const all = $derived(yes.length === ASKS.length);
</script>

<Card style="max-inline-size: 560px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">What we may do with your data</CardTitle>
    <CardDescription role="status">
      {done
        ? `Kept: ${yes.length} of ${ASKS.length}`
        : 'You can change this at any time.'}
    </CardDescription>
  </CardHeader>
  <CardContent>
    <Stack gap={4}>
      {#each ASKS as { id, name, text, must } (id)}
        <Stack direction="row" gap={3} align="center">
          <Stack gap={0} style="flex: 1">
            <Text weight="medium">{name}</Text>
            <Text size="sm" tone="muted">{text}</Text>
          </Stack>
          {#if must}
            <Badge size="sm">Has to be</Badge>
          {:else}
            <Switch
              aria-label={name}
              checked={yes.includes(id)}
              disabled={done}
              onChange={(on) => {
                yes = on ? [...yes, id] : yes.filter((one) => one !== id);
              }}
            />
          {/if}
        </Stack>
      {/each}
      <Collapsible label="The whole text">
        We keep your data for ten years, as the law asks for bills. After that it is
        deleted. You can ask for a copy, and for a change, by letter or by mail.
      </Collapsible>
      <Checkbox
        label="I have read the text"
        checked={read}
        disabled={done}
        onChange={(next: boolean) => {
          read = next;
        }}
      />
    </Stack>
  </CardContent>
  <CardFooter style="gap: 8px; flex-wrap: wrap; justify-content: flex-end">
    {#if done}
      <Button
        onPress={() => {
          done = false;
        }}
      >
        Change it
      </Button>
    {:else}
      <Button
        disabled={!read || all}
        onPress={() => {
          yes = ASKS.map(({ id }) => id);
          done = true;
        }}
      >
        Yes to all
      </Button>
      <Button
        variant="primary"
        disabled={!read}
        onPress={() => {
          done = true;
        }}
      >
        Keep my choice
      </Button>
    {/if}
  </CardFooter>
</Card>
