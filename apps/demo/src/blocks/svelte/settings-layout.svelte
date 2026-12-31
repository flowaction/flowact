<!-- Settings with their own menu on the side. A page with changes says so, and waits for you to save. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Column,
    Columns,
    Field,
    FieldGroup,
    Heading,
    Input,
    Select,
    Stack,
    Switch,
    TabNav,
    toast,
  } from '@flowact/ui-svelte';

  const PAGES = [
    { value: 'you', label: 'You', href: '#you' },
    { value: 'project', label: 'Project', href: '#project' },
    { value: 'language', label: 'Language', href: '#language' },
  ];
  const FIRST = {
    name: 'Hana Seo',
    title: 'Site lead',
    project: 'Greenhouse retrofit',
    open: true,
    language: 'en',
    week: 'monday',
  };
  const KEYS: Readonly<Record<string, readonly (keyof typeof FIRST)[]>> = {
    you: ['name', 'title'],
    project: ['project', 'open'],
    language: ['language', 'week'],
  };
  const LANGUAGES = [
    { value: 'en', label: 'English' },
    { value: 'pt', label: 'Portuguese' },
    { value: 'de', label: 'German' },
  ];
  const WEEKS = [
    { value: 'monday', label: 'Monday' },
    { value: 'sunday', label: 'Sunday' },
  ];

  let page = $state('you');
  let saved = $state.raw(FIRST);
  let now = $state.raw(FIRST);
  const put = (next: Partial<typeof FIRST>) => {
    now = { ...now, ...next };
  };
  const changed = (id: string) => KEYS[id]!.some((key) => now[key] !== saved[key]);
</script>

<Columns columns={{ base: 1, md: 4 }} gap={6}>
  <Column>
    <TabNav
      label="Settings"
      items={PAGES}
      value={page}
      onNavigate={(next, event) => {
        event.preventDefault();
        page = next;
      }}
      style="flex-direction: column; align-items: stretch"
    />
  </Column>
  <Column span={{ base: 1, md: 3 }}>
    <Stack gap={5} style="max-inline-size: 520px">
      <Stack direction="row" gap={2} align="center" style="min-block-size: 28px">
        <Heading as="h3" size={3}>
          {PAGES.find(({ value }) => value === page)!.label}
        </Heading>
        {#if changed(page)}
          <Badge size="sm" tone="warning">Not saved</Badge>
        {/if}
      </Stack>
      <FieldGroup>
        {#if page === 'you'}
          <Field label="Name">
            <Input value={now.name} onChange={(name) => put({ name })} />
          </Field>
          <Field label="Title" description="Others see it beside your name.">
            <Input value={now.title} onChange={(title) => put({ title })} />
          </Field>
        {/if}
        {#if page === 'project'}
          <Field label="Name of the project">
            <Input value={now.project} onChange={(project) => put({ project })} />
          </Field>
          <Switch
            label="Everyone here can open it"
            checked={now.open}
            onChange={(open) => put({ open })}
          />
        {/if}
        {#if page === 'language'}
          <Field label="Language">
            <Select
              items={LANGUAGES}
              value={now.language}
              onChange={(language) => language && put({ language })}
            />
          </Field>
          <Field label="A week starts on">
            <Select
              items={WEEKS}
              value={now.week}
              onChange={(week) => week && put({ week })}
            />
          </Field>
        {/if}
      </FieldGroup>
      <Stack direction="row" gap={2}>
        <Button
          variant="primary"
          disabled={!changed(page)}
          onPress={() => {
            saved = now;
            toast.success('Saved');
          }}
        >
          Save
        </Button>
        <Button
          variant="ghost"
          disabled={!changed(page)}
          onPress={() => {
            now = saved;
          }}
        >
          Undo
        </Button>
      </Stack>
    </Stack>
  </Column>
</Columns>
