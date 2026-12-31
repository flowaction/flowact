<!-- Six digits from an email: a wrong code says so, and a new one can be sent after a while. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    OtpInput,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const RIGHT = '482917';

  let code = $state('');
  let status = $state<'open' | 'wrong' | 'in'>('open');
  let wait = $state(20);
  $effect(() => {
    if (!wait) return;
    const timer = setTimeout(() => {
      wait = wait - 1;
    }, 1000);
    return () => clearTimeout(timer);
  });
  const check = (typed: string) => {
    status = typed === RIGHT ? 'in' : 'wrong';
  };
</script>

<Card style="max-inline-size: 400px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">{status === 'in' ? 'You are in' : 'Check your email'}</CardTitle>
    <CardDescription>
      {status === 'in'
        ? 'This device stays signed in for 30 days.'
        : `We sent six digits to clara@example.com. Here they are ${RIGHT}.`}
    </CardDescription>
  </CardHeader>
  <CardContent>
    {#if status === 'in'}
      <Button
        onPress={() => {
          status = 'open';
          code = '';
        }}
      >
        Start again
      </Button>
    {:else}
      <Stack gap={4}>
        <OtpInput
          aria-label="Code from the email"
          groups={[3, 3]}
          length={6}
          value={code}
          onChange={(next) => {
            code = next;
            status = 'open';
          }}
          onComplete={check}
          invalid={status === 'wrong'}
        />
        {#if status === 'wrong'}
          <Text tone="danger" size="sm" role="alert">
            That code is not right. Look for the newest email.
          </Text>
        {/if}
        <Stack direction="row" gap={2} align="center" wrap>
          <Button
            size="sm"
            disabled={wait > 0}
            onPress={() => {
              wait = 20;
              code = '';
              status = 'open';
            }}
          >
            Send a new code
          </Button>
          {#if wait > 0}
            <Text tone="muted" size="sm">in {wait} seconds</Text>
          {/if}
        </Stack>
      </Stack>
    {/if}
  </CardContent>
</Card>
