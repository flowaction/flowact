<!-- Requests that wait for you: say yes, or no with a reason. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Dialog,
    Empty,
    EmptyActions,
    EmptyTitle,
    Field,
    Form,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Tabs,
    Textarea,
    toast,
  } from '@flowact/ui-svelte';

  interface Ask {
    readonly who: string;
    readonly days: string;
    readonly note: string;
    readonly said?: 'yes' | 'no';
    readonly why?: string;
  }
  const FIRST: readonly Ask[] = [
    { who: 'Ola Berg', days: 'February 8 to 12', note: 'Nobody else is away' },
    {
      who: 'Ruth Okafor',
      days: 'February 11 to 19',
      note: 'Ola is away for two of the days',
    },
    { who: 'Kenji Arai', days: 'January 28', note: 'The glass is due that day' },
  ];

  let asks = $state.raw(FIRST);
  let tab = $state('open');
  let no = $state<string>();
  const say = (who: string, said: 'yes' | 'no', why?: string) => {
    const asksBefore = asks;
    asks = asksBefore.map((one) =>
      one.who === who ? { ...one, said, ...(why && { why }) } : one
    );
    toast(`${who} gets your answer`, {
      action: {
        label: 'Undo',
        onPress: () => {
          asks = asksBefore;
        },
      },
    });
  };
  const shown = $derived(asks.filter((one) => (tab === 'open' ? !one.said : one.said)));
</script>

<Stack gap={3}>
  <Tabs
    label="Requests"
    items={[
      {
        value: 'open',
        label: 'Waiting',
        count: asks.filter((one) => !one.said).length,
      },
      {
        value: 'done',
        label: 'Answered',
        count: asks.filter((one) => one.said).length,
      },
    ]}
    value={tab}
    onChange={(next: string) => {
      tab = next;
    }}
  />
  {#if shown.length}
    <ItemList divided>
      {#each shown as one (one.who)}
        <li>
          <Item style="flex-wrap: wrap">
            <ItemMedia><Avatar name={one.who} decorative /></ItemMedia>
            <ItemContent style="flex: 1 1 180px">
              <ItemTitle>{one.who}, {one.days}</ItemTitle>
              <ItemDescription>{one.why ?? one.note}</ItemDescription>
            </ItemContent>
            <ItemActions>
              {#if one.said}
                <Badge tone={one.said === 'yes' ? 'success' : 'danger'}>
                  {one.said === 'yes' ? 'Approved' : 'Refused'}
                </Badge>
              {:else}
                <Button
                  size="sm"
                  variant="primary"
                  onPress={() => say(one.who, 'yes')}
                  aria-label={`Approve ${one.who}`}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  onPress={() => {
                    no = one.who;
                  }}
                  aria-label={`Refuse ${one.who}`}
                >
                  Refuse
                </Button>
              {/if}
            </ItemActions>
          </Item>
        </li>
      {/each}
    </ItemList>
  {:else}
    <Empty style="margin-inline: auto">
      <EmptyTitle>
        {tab === 'open' ? 'Nothing waits for you' : 'No answers yet'}
      </EmptyTitle>
      <EmptyActions>
        <Button
          onPress={() => {
            asks = FIRST;
            tab = 'open';
          }}
        >
          Start again
        </Button>
      </EmptyActions>
    </Empty>
  {/if}
  <Dialog
    title={`Refuse ${no ?? ''}?`}
    size="sm"
    open={!!no}
    onOpenChange={(open) => {
      if (!open) no = undefined;
    }}
  >
    <Form
      onSubmit={({ why }) => {
        say(no!, 'no', String(why));
        no = undefined;
      }}
    >
      <Stack gap={4}>
        <Field
          label="Reason"
          name="why"
          required
          description="They read this word for word."
        >
          <Textarea rows={3} />
        </Field>
        <Button type="submit" variant="primary" tone="danger">Refuse</Button>
      </Stack>
    </Form>
  </Dialog>
</Stack>
