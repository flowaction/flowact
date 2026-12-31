<!-- Other apps that work with this one: what each may do, and how to cut it off. -->
<script lang="ts">
  import {
    AlertDialog,
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  interface App {
    readonly id: string;
    readonly name: string;
    readonly text: string;
    readonly may: readonly string[];
    readonly on: boolean;
    readonly broken?: boolean;
  }
  const FIRST: readonly App[] = [
    {
      id: 'mail',
      name: 'Mail',
      text: 'Letters become tasks',
      may: ['Read letters you mark', 'Write drafts'],
      on: true,
    },
    {
      id: 'books',
      name: 'Bookkeeping',
      text: 'Invoices go over by themselves',
      may: ['Read invoices'],
      on: true,
      broken: true,
    },
    {
      id: 'calendar',
      name: 'Calendar',
      text: 'Meetings on both sides',
      may: ['Read your calendar', 'Add meetings'],
      on: false,
    },
  ];

  let apps = $state.raw(FIRST);
  let asking = $state<App>();
  const put = (id: string, next: Partial<App>) => {
    apps = apps.map((one) => (one.id === id ? { ...one, ...next } : one));
  };
</script>

<Stack gap={3} style="max-inline-size: 640px; margin-inline: auto">
  <ItemList divided>
    {#each apps as app (app.id)}
      <li>
        <Item style="flex-wrap: wrap">
          <ItemContent style="flex: 1 1 200px">
            <ItemTitle>
              {app.name}{#if app.on}
                <Badge size="sm" tone={app.broken ? 'danger' : 'success'}>
                  {app.broken ? 'Has to sign in again' : 'Connected'}
                </Badge>
              {/if}
            </ItemTitle>
            <ItemDescription>{app.text}</ItemDescription>
          </ItemContent>
          <ItemActions>
            {#if app.on}{#if app.broken}
                <Button
                  size="sm"
                  variant="primary"
                  aria-label={`Sign in again: ${app.name}`}
                  onPress={() => put(app.id, { broken: false })}
                >
                  Sign in again
                </Button>
              {/if}
              <AlertDialog
                title={`Cut off ${app.name}?`}
                description="What it brought so far stays."
                tone="danger"
                messages={{ confirm: 'Cut it off' }}
                onConfirm={() => put(app.id, { on: false, broken: false })}
              >
                {#snippet trigger(props)}
                  <Button size="sm" aria-label={`Cut off ${app.name}`} {...props}>
                    Cut off
                  </Button>
                {/snippet}
              </AlertDialog>
            {:else}
              <Button
                size="sm"
                aria-label={`Connect ${app.name}`}
                onPress={() => {
                  asking = app;
                }}
              >
                Connect
              </Button>
            {/if}
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
  <Dialog
    title={`Connect ${asking?.name ?? ''}`}
    size="sm"
    open={!!asking}
    onOpenChange={(open) => {
      if (!open) asking = undefined;
    }}
  >
    <Stack gap={4}>
      <Text>It will be able to:</Text>
      <ul style="margin: 0; padding-inline-start: 20px">
        {#each asking?.may as one (one)}
          <li>{one}</li>
        {/each}
      </ul>
      <Stack direction="row" gap={2} justify="end">
        <Button
          variant="ghost"
          onPress={() => {
            asking = undefined;
          }}
        >
          Not now
        </Button>
        <Button
          variant="primary"
          onPress={() => {
            put(asking!.id, { on: true });
            asking = undefined;
          }}
        >
          Allow it
        </Button>
      </Stack>
    </Stack>
  </Dialog>
</Stack>
