<!-- Paste lines from a mail or a sheet, and see what becomes of each before it is added. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Column,
    Columns,
    Field,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
    Textarea,
  } from '@flowact/ui-svelte';

  const FIRST =
    'Lena Voss, lena@example.com\nTomas Berg; tomas@example\nMei Tanaka\tmei@example.com\nMei Tanaka, mei@example.com';
  /** One line is a name and an address, with a comma, a semicolon, or a tab between. */
  function read(text: string) {
    const seen = new Set<string>();
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name = '', mail = ''] = line.split(/[,;\t]/).map((part) => part.trim());
        const wrong = !/^\S+@\S+\.\S+$/.test(mail)
          ? 'No address'
          : seen.has(mail)
            ? 'Twice'
            : undefined;
        seen.add(mail);
        return { name, mail, wrong };
      });
  }

  let text = $state.raw(FIRST);
  let added = $state(0);
  const rows = $derived(read(text));
  const good = $derived(rows.filter(({ wrong }) => !wrong).length);
</script>

<Columns columns={{ base: 1, md: 2 }} gap={5}>
  <Column>
    <Field label="Paste people here" description="A name and an address on each line">
      <Textarea
        rows={8}
        value={text}
        onChange={(next) => {
          text = next;
          added = 0;
        }}
      />
    </Field>
  </Column>
  <Column>
    <Stack gap={3}>
      <Text role="status" weight="medium">
        {added ? `${added} added` : `${good} of ${rows.length} can be added`}
      </Text>
      <ItemList divided aria-label="What was read">
        {#each rows as { name, mail, wrong }, i (i)}
          <li>
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{name}</ItemTitle>
                <ItemDescription>{mail || 'Nothing after the name'}</ItemDescription>
              </ItemContent>
              {#if wrong}
                <ItemActions>
                  <Badge size="sm" tone="warning">{wrong}</Badge>
                </ItemActions>
              {/if}
            </Item>
          </li>
        {/each}
      </ItemList>
      <Stack direction="row" justify="end">
        <Button
          variant="primary"
          disabled={!good}
          onPress={() => {
            const goodBefore = good;
            text = '';
            added = goodBefore;
          }}
        >
          Add {good}
        </Button>
      </Stack>
    </Stack>
  </Column>
</Columns>
