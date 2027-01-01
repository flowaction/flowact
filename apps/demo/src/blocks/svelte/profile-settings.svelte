<!-- Your picture, your name, and what the others see, with a card that shows it. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    Field,
    FileUpload,
    Form,
    Input,
    Stack,
    Switch,
    Text,
    Textarea,
  } from '@flowact/ui-svelte';

  const FIRST = {
    name: 'Hana Seo',
    role: 'Site lead',
    about: 'I open the site at eight.',
    mail: true,
  };

  let saved = $state.raw(FIRST);
  let me = $state.raw(FIRST);
  let src = $state<string>();
  const changed = $derived(JSON.stringify(me) !== JSON.stringify(saved));
  const pick = (file?: File) => {
    if (src) URL.revokeObjectURL(src);
    src = file && URL.createObjectURL(file);
  };
</script>

<Columns columns={{ base: 1, md: 5 }} gap={5}>
  <Column span={{ base: 1, md: 3 }}>
    <Form
      onSubmit={() => {
        saved = me;
      }}
    >
      <Stack gap={4}>
        <FileUpload
          aria-label="Your picture"
          accept="image/*"
          maxSize={2_000_000}
          variant="button"
          list={false}
          description="Up to 2 MB"
          onChange={(files) => pick(files.at(-1))}
        />
        <Field label="Name" required>
          <Input
            autocomplete="name"
            value={me.name}
            onChange={(name) => {
              me = { ...me, name };
            }}
          />
        </Field>
        <Field label="What you do">
          <Input
            value={me.role}
            onChange={(role) => {
              me = { ...me, role };
            }}
          />
        </Field>
        <Field label="A few words">
          <Textarea
            rows={2}
            maxlength={80}
            value={me.about}
            onChange={(about) => {
              me = { ...me, about };
            }}
          />
        </Field>
        <Switch
          label="Show my address to the others"
          checked={me.mail}
          onChange={(mail) => {
            me = { ...me, mail };
          }}
        />
        <Stack direction="row" gap={2} align="center" justify="end">
          <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
            {changed ? 'Not saved' : 'Saved'}
          </Text>
          <Button
            variant="ghost"
            disabled={!changed}
            onPress={() => {
              me = saved;
            }}
          >
            Undo
          </Button>
          <Button type="submit" variant="primary" disabled={!changed}>Save</Button>
        </Stack>
      </Stack>
    </Form>
  </Column>
  <Column span={{ base: 1, md: 2 }}>
    <Stack gap={2}>
      <Text size="sm" tone="muted">What the others see</Text>
      <Card>
        <CardContent>
          <Stack gap={3} align="center">
            <Avatar
              name={me.name || '?'}
              size="lg"
              decorative
              src={src ? src : undefined}
            />
            <Stack gap={0} align="center">
              <Text weight="medium">{me.name}</Text>
              <Text size="sm" tone="muted">{me.role}</Text>
            </Stack>
            <Text style="text-align: center; overflow-wrap: anywhere">{me.about}</Text>
            {#if me.mail}
              <Text size="sm" tone="muted">hana@example.com</Text>
            {/if}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  </Column>
</Columns>
