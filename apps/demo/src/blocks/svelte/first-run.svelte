<!-- What to do first in a new workspace: four steps, one open at a time, and gone when all are done. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Collapsible,
    Progress,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const STEPS = [
    {
      id: 'project',
      name: 'Make your first project',
      text: 'Give it a name and the day it starts.',
      does: 'Make a project',
    },
    {
      id: 'people',
      name: 'Invite two people',
      text: 'They see the plan and what is theirs.',
      does: 'Invite people',
    },
    {
      id: 'tasks',
      name: 'Bring your tasks',
      text: 'From a table, a calendar, or by hand.',
      does: 'Choose a file',
    },
    {
      id: 'phone',
      name: 'Get the app on your phone',
      text: 'It works without a connection too.',
      does: 'Send me the link',
    },
  ];

  let done = $state.raw<readonly string[]>(['project']);
  let open = $state<string | undefined>('people');
  let away = $state(false);
  const finish = (id: string) => {
    const now = [...done, id];
    done = now;
    open = STEPS.find((one) => !now.includes(one.id))?.id;
  };
  const all = $derived(done.length === STEPS.length);
</script>

{#if away}
  <Stack align="center">
    <Button
      variant="ghost"
      onPress={() => {
        away = false;
      }}
    >
      Show the first steps again
    </Button>
  </Stack>
{:else}
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">{all ? 'You are ready' : 'First steps'}</CardTitle>
      <CardDescription role="status">
        {done.length} of {STEPS.length} done
      </CardDescription>
      <CardAction>
        <Button
          size="sm"
          variant="ghost"
          onPress={() => {
            away = true;
          }}
        >
          Hide
        </Button>
      </CardAction>
    </CardHeader>
    <CardContent>
      <Stack gap={3}>
        <Progress
          label="First steps"
          hideLabel
          size="sm"
          value={done.length}
          max={STEPS.length}
          tone={all ? 'success' : 'primary'}
        />
        {#each STEPS as { id, name, text, does } (id)}
          <Collapsible
            label={done.includes(id) ? `${name}, done` : name}
            open={open === id}
            onOpenChange={(on) => {
              open = on ? id : undefined;
            }}
          >
            <Stack gap={3}>
              <Text tone="muted">{text}</Text>
              <Stack direction="row">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={done.includes(id)}
                  onPress={() => finish(id)}
                >
                  {does}
                </Button>
              </Stack>
            </Stack>
          </Collapsible>
        {/each}
      </Stack>
    </CardContent>
  </Card>
{/if}
