<!-- Changing one of many: this one, this and the next ones, or all. The list shows what each choice does. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    RadioGroup,
    Stack,
  } from '@flowact/ui-svelte';

  const DATES = ['January 6', 'January 13', 'January 20', 'January 27', 'February 3'];
  const HERE = 2;
  const SCOPES = [
    { value: 'one', label: 'Only January 20' },
    { value: 'next', label: 'January 20 and the ones after it' },
    { value: 'all', label: 'All five' },
  ];
  const moved = (scope: string | undefined, i: number) =>
    scope === 'all' ||
    (scope === 'one' && i === HERE) ||
    (scope === 'next' && i >= HERE);

  let scope = $state('one');
  let done = $state<string>();
  let open = $state(false);
</script>

<Stack gap={3}>
  <ItemList divided>
    {#each DATES as day, i (day)}
      <li>
        <Item size="sm">
          <ItemContent>
            <ItemTitle>
              Site meeting, {day}, {moved(done, i) ? '14:00' : '09:00'}
            </ItemTitle>
          </ItemContent>
          <ItemActions>
            {#if moved(done, i)}
              <Badge size="sm">Moved</Badge>
            {/if}
            {#if i === HERE && !done}
              <Button
                size="sm"
                onPress={() => {
                  open = true;
                }}
              >
                Move to 14:00
              </Button>
            {/if}
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
  {#if done}
    <Stack direction="row">
      <Button
        size="sm"
        onPress={() => {
          done = undefined;
        }}
      >
        Undo
      </Button>
    </Stack>
  {/if}
  <Dialog
    title="Which meetings move?"
    size="sm"
    {open}
    onOpenChange={(next: boolean) => {
      open = next;
    }}
  >
    <Stack gap={4}>
      <RadioGroup
        label="Meetings"
        items={SCOPES}
        value={scope}
        onChange={(next: string) => {
          scope = next;
        }}
      />
      <Stack direction="row" gap={2} justify="end">
        <Button
          variant="ghost"
          onPress={() => {
            open = false;
          }}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          onPress={() => {
            done = scope;
            open = false;
          }}
        >
          Move {DATES.filter((_, i) => moved(scope, i)).length}
        </Button>
      </Stack>
    </Stack>
  </Dialog>
</Stack>
