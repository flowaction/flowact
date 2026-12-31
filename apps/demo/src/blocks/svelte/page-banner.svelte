<!-- News for everyone over a page, one at a time, that stays away once it is closed. -->
<script lang="ts">
  import {
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Button,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const NEWS = [
    {
      id: 'stop',
      tone: 'warning',
      title: 'Closed for an hour on Sunday',
      text: 'From 06:00 to 07:00 nobody can sign in.',
      act: 'Remind me',
    },
    {
      id: 'new',
      tone: 'info',
      title: 'Plans can be printed',
      text: 'Open a plan, then Export.',
      act: 'Try it',
    },
    {
      id: 'end',
      tone: 'danger',
      title: 'Your trial ends in three days',
      text: 'After that you can read, but not change.',
      act: 'Choose a plan',
    },
  ] as const;

  let left = $state.raw<readonly string[]>(NEWS.map(({ id }) => id));
  let at = $state(0);
  const shown = $derived(NEWS.filter(({ id }) => left.includes(id)));
  const one = $derived(shown[Math.min(at, shown.length - 1)]);
  const close = () => {
    left = left.filter((id) => id !== one!.id);
    at = 0;
  };
</script>

<Stack
  gap={0}
  style="border: 1px solid var(--fs-border); border-radius: 10px; overflow: hidden"
>
  {#if one}
    <Alert tone={one.tone} style="border-radius: 0">
      <AlertTitle>{one.title}</AlertTitle>
      <AlertDescription>{one.text}</AlertDescription>
      <AlertActions>
        {#if shown.length > 1}
          <Button
            size="sm"
            variant="ghost"
            onPress={() => {
              at = (at + 1) % shown.length;
            }}
          >
            {Math.min(at, shown.length - 1) + 1} of {shown.length}, next
          </Button>
        {/if}
        <Button size="sm" onPress={() => void toast(one.title)}>{one.act}</Button>
        <Button size="sm" variant="ghost" onPress={close}>Close</Button>
      </AlertActions>
    </Alert>
  {/if}
  <Stack gap={3} align="center" style="padding: 48px 20px">
    <Text tone="muted">Your page goes on here.</Text>
    {#if !shown.length}
      <Button
        size="sm"
        onPress={() => {
          left = NEWS.map(({ id }) => id);
        }}
      >
        Show the news again
      </Button>
    {/if}
  </Stack>
</Stack>
