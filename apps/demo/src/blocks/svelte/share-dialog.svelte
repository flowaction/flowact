<!-- Who can open this, what each of them may do, and a link for the rest. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    CopyButton,
    Dialog,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Select,
    Separator,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const RIGHTS = [
    { value: 'write', label: 'Can change it' },
    { value: 'read', label: 'Can read it' },
    { value: 'none', label: 'Take out' },
  ];
  const LINK = [
    { value: 'closed', label: 'Only people in the list' },
    { value: 'team', label: 'Everyone in the team' },
    { value: 'all', label: 'Anyone with the link' },
  ];

  let people = $state.raw([
    { name: 'Ola Berg', mail: 'ola@example.com', right: 'write' },
    { name: 'Kenji Arai', mail: 'kenji@example.com', right: 'read' },
  ]);
  let link = $state('closed');
  let mail = $state('');
  const add = () => {
    people = [...people, { name: mail.split('@')[0]!, mail, right: 'read' }];
    mail = '';
  };
</script>

<Item variant="outline" style="max-inline-size: 560px; margin-inline: auto">
  <ItemContent>
    <ItemTitle>Offer Porto.pdf</ItemTitle>
    <ItemDescription>
      {people.length + 1} people, {LINK.find(
        ({ value }) => value === link
      )!.label.toLowerCase()}
    </ItemDescription>
  </ItemContent>
  <ItemActions>
    <Dialog title="Share Offer Porto.pdf">
      {#snippet trigger(props)}
        <Button variant="primary" {...props}>Share</Button>
      {/snippet}
      <Stack gap={4}>
        <Form onSubmit={add}>
          <Stack direction="row" gap={2} align="end">
            <Field label="Add someone" style="flex: 1">
              <Input
                type="email"
                placeholder="name@example.com"
                required
                value={mail}
                onChange={(next: string) => {
                  mail = next;
                }}
              />
            </Field>
            <Button
              type="submit"
              disabled={!mail.includes('@') || people.some((one) => one.mail === mail)}
            >
              Add
            </Button>
          </Stack>
        </Form>
        <ItemList>
          <li>
            <Item size="xs">
              <ItemMedia><Avatar name="Hana Seo" size="sm" decorative /></ItemMedia>
              <ItemContent><ItemTitle>Hana Seo, you</ItemTitle></ItemContent>
              <ItemActions><Text tone="muted" size="sm">Owner</Text></ItemActions>
            </Item>
          </li>
          {#each people as one (one.mail)}
            <li>
              <Item size="xs">
                <ItemMedia><Avatar name={one.name} size="sm" decorative /></ItemMedia>
                <ItemContent><ItemTitle>{one.name}</ItemTitle></ItemContent>
                <ItemActions>
                  <Select
                    aria-label={`What ${one.name} may do`}
                    size="sm"
                    items={RIGHTS}
                    value={one.right}
                    onChange={(right) => {
                      if (right)
                        people =
                          right === 'none'
                            ? people.filter((is) => is !== one)
                            : people.map((is) => (is === one ? { ...is, right } : is));
                    }}
                  />
                </ItemActions>
              </Item>
            </li>
          {/each}
        </ItemList>
        <Separator />
        <Field label="Who else can open it">
          <Select
            items={LINK}
            value={link}
            onChange={(next) => {
              if (next) link = next;
            }}
          />
        </Field>
        <Stack direction="row" gap={2} align="center">
          <Input
            aria-label="Link"
            readOnly
            value="https://example.com/s/offer-porto"
            style="flex: 1"
          />
          <CopyButton
            value="https://example.com/s/offer-porto"
            variant="outline"
            showLabel
          />
        </Stack>
      </Stack>
    </Dialog>
  </ItemActions>
</Item>
