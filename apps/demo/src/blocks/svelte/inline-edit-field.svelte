<!-- Text that turns into a field when you press it. Enter keeps it, Escape does not. -->
<script lang="ts">
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Stack,
    Text,
  } from '@flowact/ui-svelte';
  import Edit from './inline-edit-field-edit.svelte';

  const FACTS = [
    { id: 'name', label: 'Name', text: 'Greenhouse retrofit' },
    { id: 'place', label: 'Place', text: 'Rua das Flores 12' },
    { id: 'phone', label: 'Phone', text: '' },
  ];

  let facts = $state.raw(FACTS);
</script>

<Card style="max-inline-size: 480px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">The project</CardTitle>
    <CardDescription>Press a value to change it.</CardDescription>
  </CardHeader>
  <CardContent>
    <Stack gap={2}>
      {#each facts as { id, label, text } (id)}
        <div
          style="display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 10px; align-items: center"
        >
          <Text size="sm" tone="muted">{label}</Text>
          <Edit
            {label}
            {text}
            onKeep={(next) => {
              facts = facts.map((one) =>
                one.id === id ? { ...one, text: next } : one
              );
            }}
          />
        </div>
      {/each}
    </Stack>
  </CardContent>
</Card>
