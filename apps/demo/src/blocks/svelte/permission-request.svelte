<!-- Before the browser asks, say what for. And what to do when the answer was no. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Card,
    CardContent,
    Dialog,
    Heading,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  type State = 'ask' | 'yes' | 'no';
  const WORDS = {
    ask: [
      'Hear when a task is yours',
      'We send a message when somebody gives you a task, and at no other time. Your browser asks once.',
    ],
    yes: [
      'Messages are on',
      'You hear about new tasks, even when this page is closed.',
    ],
    no: [
      'Your browser said no',
      'It does not ask twice. Open the lock beside the address, choose Notifications, then Allow.',
    ],
  } as const;

  let status = $state<State>('ask');
  let asking = $state(false);
  const [title, text] = $derived(WORDS[status]);
  const answer = (next: State) => {
    status = next;
    asking = false;
  };
</script>

<Card style="max-inline-size: 460px; margin-inline: auto">
  <CardContent>
    <Stack gap={4}>
      <Stack gap={2} role="status">
        <Stack direction="row" gap={2} align="center">
          <Heading as="h3" size={3}>{title}</Heading>
          {#if status !== 'ask'}
            <Badge tone={status === 'yes' ? 'success' : 'danger'}>
              {status === 'yes' ? 'On' : 'Off'}
            </Badge>
          {/if}
        </Stack>
        <Text>{text}</Text>
      </Stack>
      <Stack direction="row" gap={2} wrap>
        {#if status === 'ask'}
          <Dialog
            title="The browser asks"
            description="Here your app calls Notification.requestPermission()."
            size="sm"
            open={asking}
            onOpenChange={(next: boolean) => {
              asking = next;
            }}
          >
            {#snippet trigger(props)}
              <Button variant="primary" {...props}>Turn messages on</Button>
            {/snippet}
            <Stack direction="row" gap={2} justify="end">
              <Button onPress={() => answer('no')}>Block</Button>
              <Button variant="primary" onPress={() => answer('yes')}>Allow</Button>
            </Stack>
          </Dialog>
          <Button variant="ghost" onPress={() => void toast('We ask again next week')}>
            Not now
          </Button>
        {/if}
        {#if status !== 'ask'}
          <Button
            onPress={() => {
              status = 'ask';
            }}
          >
            {status === 'yes' ? 'Turn them off' : 'I have changed it'}
          </Button>
        {/if}
      </Stack>
    </Stack>
  </CardContent>
</Card>
