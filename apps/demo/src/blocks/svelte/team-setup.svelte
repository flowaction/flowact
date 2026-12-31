<!-- A new team in one go: its name, its people, and what each may do. -->
<script lang="ts">
  import {
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Field,
    Form,
    Input,
    NativeSelect,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const ROLES = [
    { value: 'lead', label: 'Leads' },
    { value: 'member', label: 'Works' },
    { value: 'guest', label: 'Reads' },
  ];
  const LINKS: Readonly<Record<string, string>> = { ä: 'a', ö: 'o', ü: 'u' };
  const short = (name: string) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[äöü]/g, (is) => LINKS[is]!)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  let name = $state('Glass and roofs');
  let people = $state.raw([
    { mail: 'hana@example.com', role: 'lead' },
    { mail: '', role: 'member' },
  ]);
  let made = $state(false);
  const put = (i: number, next: Partial<(typeof people)[number]>) => {
    people = people.map((one, at) => (at === i ? { ...one, ...next } : one));
  };
  const good = $derived(people.filter(({ mail }) => mail.trim()));
  const leads = $derived(good.some(({ role }) => role === 'lead'));
</script>

{#if made}
  <Empty style="margin-inline: auto">
    <EmptyTitle>{name} is ready</EmptyTitle>
    <EmptyDescription>
      {good.length}
      {good.length === 1 ? 'person gets' : 'people get'} a letter.
    </EmptyDescription>
    <EmptyActions>
      <Button
        onPress={() => {
          made = false;
        }}
      >
        Change it
      </Button>
    </EmptyActions>
  </Empty>
{:else}
  <Form
    style="max-inline-size: 560px; margin-inline: auto"
    onSubmit={() => {
      if (leads) made = true;
    }}
  >
    <Stack gap={4}>
      <Field
        label="Name of the team"
        required
        description={`Its address: flow.example/${short(name)}`}
      >
        <Input
          value={name}
          onChange={(next: string) => {
            name = next;
          }}
        />
      </Field>
      <Stack gap={2}>
        <Text weight="medium">People</Text>
        {#each people as { mail, role }, i (i)}
          <Stack direction="row" gap={2} align="center">
            <div style="flex: 1; min-inline-size: 0">
              <Input
                type="email"
                aria-label={`Address ${i + 1}`}
                placeholder="name@example.com"
                value={mail}
                onChange={(next) => put(i, { mail: next })}
              />
            </div>
            <div style="inline-size: 100px">
              <NativeSelect
                aria-label={`Role ${i + 1}`}
                items={ROLES}
                value={role}
                onChange={(next) => put(i, { role: next })}
              />
            </div>
          </Stack>
        {/each}
        <Stack direction="row">
          <Button
            size="sm"
            onPress={() => {
              people = [...people, { mail: '', role: 'member' }];
            }}
          >
            One more
          </Button>
        </Stack>
      </Stack>
      <Stack direction="row" gap={3} align="center" justify="end">
        <Text
          role="status"
          size="sm"
          tone={leads ? 'muted' : 'danger'}
          style="margin-inline-end: auto"
        >
          {leads
            ? `${good.length} of ${people.length} filled in`
            : 'Somebody has to lead'}
        </Text>
        <Button type="submit" variant="primary" disabled={!leads}>Make the team</Button>
      </Stack>
    </Stack>
  </Form>
{/if}
