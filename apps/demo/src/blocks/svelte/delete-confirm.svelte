<!-- Two ways to be careful: an undo for what is small, and the name typed again for what is not. -->
<script lang="ts">
  import {
    Button,
    Dialog,
    Field,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const NAME = 'Greenhouse retrofit';

  let draft = $state(true);
  let plan = $state(true);
  let typed = $state('');
  const removeDraft = () => {
    draft = false;
    toast('The draft is deleted', {
      action: {
        label: 'Undo',
        onPress: () => {
          draft = true;
        },
      },
    });
  };
</script>

<Stack gap={3}>
  <ItemList divided>
    {#if draft}
      <li>
        <Item>
          <ItemContent>
            <ItemTitle>Draft of the second phase</ItemTitle>
            <ItemDescription>Goes at once, and can come back.</ItemDescription>
          </ItemContent>
          <ItemActions><Button onPress={removeDraft}>Delete</Button></ItemActions>
        </Item>
      </li>
    {/if}
    {#if plan}
      <li>
        <Item>
          <ItemContent>
            <ItemTitle>{NAME}</ItemTitle>
            <ItemDescription>42 tasks and 5 files. Cannot come back.</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Dialog
              title={`Delete ${NAME}?`}
              description="Its 42 tasks and 5 files go with it, for everyone."
              size="sm"
              onOpenChange={() => {
                typed = '';
              }}
            >
              {#snippet trigger(props)}
                <Button tone="danger" {...props}>Delete</Button>
              {/snippet}
              {#snippet children(close)}
                <Stack gap={4}>
                  <Field label={`Type ${NAME} to go on`}>
                    <Input
                      autocomplete="off"
                      value={typed}
                      onChange={(next: string) => {
                        typed = next;
                      }}
                    />
                  </Field>
                  <Stack direction="row" gap={2} justify="end">
                    <Button variant="ghost" onPress={() => close()}>Keep it</Button>
                    <Button
                      variant="primary"
                      tone="danger"
                      disabled={typed.trim() !== NAME}
                      onPress={() => {
                        close();
                        plan = false;
                        toast(`${NAME} is deleted`);
                      }}
                    >
                      Delete for good
                    </Button>
                  </Stack>
                </Stack>
              {/snippet}
            </Dialog>
          </ItemActions>
        </Item>
      </li>
    {/if}
  </ItemList>
  {#if !(draft && plan)}
    <Stack direction="row" gap={2} align="center">
      <Text tone="muted" size="sm">Deleted here only.</Text>
      <Button
        size="sm"
        onPress={() => {
          draft = true;
          plan = true;
        }}
      >
        Bring both back
      </Button>
    </Stack>
  {/if}
</Stack>
