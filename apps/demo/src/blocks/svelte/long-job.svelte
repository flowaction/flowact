<!-- Work that takes minutes: how far, how long still, what it does now, and a way to leave it. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Progress,
    ProgressCircle,
    Stack,
    Text,
    Trace,
    TraceStep,
  } from '@flowact/ui-svelte';

  const STEPS = [
    'Read the file',
    'Check 2,400 rows',
    'Look for doubles',
    'Write the customers',
  ];

  let done = $state(8);
  let status = $state<'runs' | 'stopped' | 'away'>('runs');
  const over = $derived(done >= 100);
  // Stands in for the news from your server.
  $effect(() => {
    void done;
    if (status === 'stopped' || over) return;
    const timer = setTimeout(() => {
      done = Math.min(100, done + 4);
    }, 500);
    return () => clearTimeout(timer);
  });
  const at = $derived(Math.min(STEPS.length - 1, Math.floor(done / 25)));
  const left = $derived(Math.ceil((100 - done) / 8));
  const again = () => {
    done = 0;
    status = 'runs';
  };
</script>

{#if status === 'away' && !over}
  <Stack
    direction="row"
    gap={3}
    align="center"
    style="max-inline-size: 520px; margin-inline: auto; padding: 12px; border: 1px solid var(--fs-border); border-radius: 8px"
  >
    <ProgressCircle label="Import of the customers" size="sm" value={done} />
    <Text style="flex: 1">Importing, {done}%</Text>
    <Button
      size="sm"
      onPress={() => {
        status = 'runs';
      }}
    >
      Show it
    </Button>
  </Stack>
{:else}
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Import of the customers</CardTitle>
      <CardDescription role="status">
        {over
          ? '2,388 are in, 12 were there already'
          : status === 'stopped'
            ? 'Stopped. Nothing was changed.'
            : `About ${left} ${left === 1 ? 'second' : 'seconds'} left`}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack gap={4}>
        <Progress
          label="How far it is"
          value={done}
          showValue
          tone={over ? 'success' : status === 'stopped' ? 'danger' : 'primary'}
        />
        <Trace>
          {#each STEPS as label, i (label)}
            <TraceStep
              {label}
              state={over || i < at
                ? 'done'
                : i > at || status === 'stopped'
                  ? 'pending'
                  : 'running'}
            />
          {/each}
        </Trace>
      </Stack>
    </CardContent>
    <CardFooter style="gap: 8px; justify-content: flex-end">
      {#if over || status === 'stopped'}
        <Button onPress={again}>Run it again</Button>
      {:else}
        <Button
          variant="ghost"
          onPress={() => {
            status = 'stopped';
          }}
        >
          Stop
        </Button>
        <Button
          onPress={() => {
            status = 'away';
          }}
        >
          Go on in the background
        </Button>
      {/if}
    </CardFooter>
  </Card>
{/if}
