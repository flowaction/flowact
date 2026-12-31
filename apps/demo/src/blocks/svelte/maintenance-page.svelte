<!-- The app is closed for a while: until when, what still works, and word when it is over. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Field,
    Form,
    Heading,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Progress,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const PARTS = [
    { name: 'Plans', state: 'Read only' },
    { name: 'Orders', state: 'Closed' },
    { name: 'Files', state: 'Works' },
  ];
  const TONE = {
    Works: 'success',
    'Read only': 'warning',
    Closed: 'danger',
  } as Readonly<Record<string, 'success' | 'warning' | 'danger'>>;

  let left = $state(42);
  let told = $state<string>();
  $effect(() => {
    if (!left) return;
    const timer = setTimeout(() => {
      left = left - 1;
    }, 60_000);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={5} style="max-inline-size: 520px; margin-inline: auto; padding-block: 16px">
  <Stack gap={2} align="center">
    <Heading as="h3" size={2} style="text-align: center">
      {left ? `Back in ${left} minutes` : 'We are back'}
    </Heading>
    <Text tone="muted" style="text-align: center">
      We move to a faster server. Nothing of yours is lost.
    </Text>
  </Stack>
  <Progress label="How far the move is" value={60 - left} max={60} />
  <ItemList divided aria-label="What works">
    {#each PARTS as { name, state } (name)}
      <li>
        <Item size="sm">
          <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
          <ItemActions>
            <Badge size="sm" tone={left ? TONE[state]! : 'success'}>
              {left ? state : 'Works'}
            </Badge>
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
  {#if told}
    <Text role="status">We write to {told} when it is over.</Text>
  {:else}
    <Form
      onSubmit={({ email }) => {
        told = String(email);
      }}
    >
      <Stack direction="row" gap={2} align="end">
        <div style="flex: 1">
          <Field label="Tell me when it is over" name="email" required>
            <Input type="email" autocomplete="email" />
          </Field>
        </div>
        <Button type="submit">Tell me</Button>
      </Stack>
    </Form>
  {/if}
  <Stack direction="row" justify="center">
    <Button
      variant="ghost"
      onPress={() => {
        left = left ? 0 : 42;
      }}
    >
      {left ? 'Skip the wait' : 'Start again'}
    </Button>
  </Stack>
</Stack>
