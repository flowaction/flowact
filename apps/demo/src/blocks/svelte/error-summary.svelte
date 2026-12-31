<!-- What is wrong with a long form, on top, with a link to each field. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    Field,
    Input,
    Link,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const FIELDS = [
    {
      id: 'name',
      label: 'Name of the project',
      wrong: (is: string) => !is.trim() && 'Give the project a name',
    },
    {
      id: 'email',
      label: 'Email of the customer',
      wrong: (is: string) =>
        !/^\S+@\S+\.\S+$/.test(is) && 'Write an address like name@example.com',
    },
    {
      id: 'budget',
      label: 'Budget in euros',
      wrong: (is: string) => !(Number(is) > 0) && 'Write a number above 0',
    },
    { id: 'place', label: 'Place', wrong: () => false as const },
  ];

  let values = $state.raw<Readonly<Record<string, string>>>({
    name: '',
    email: 'clara@',
    budget: 'about 5000',
    place: 'Lisbon',
  });
  let tried = $state(false);
  let top = $state<HTMLDivElement>();
  const wrong = $derived(
    FIELDS.flatMap((field) => {
      const text = field.wrong(values[field.id]!);
      return text ? [{ id: field.id, text }] : [];
    })
  );
  $effect(() => {
    if (tried) top?.focus();
  });
  const goTo = (id: string) => document.getElementById(`project-${id}`)?.focus();
  const send = () => {
    if (!wrong.length) return void toast.success('The project is made');
    if (tried) top?.focus();
    tried = true;
  };
</script>

<form
  novalidate
  style="max-inline-size: 520px; margin-inline: auto"
  onsubmit={(event) => (event.preventDefault(), send())}
>
  <Stack gap={4}>
    {#if tried && wrong.length > 0}
      <div bind:this={top} tabindex={-1}>
        <Alert tone="danger">
          <AlertTitle>
            {wrong.length}
            {wrong.length === 1 ? 'field needs' : 'fields need'} another look
          </AlertTitle>
          <AlertDescription>
            <ul style="margin: 0; padding-inline-start: 18px">
              {#each wrong as { id, text } (id)}
                <li>
                  <Link
                    href={`#project-${id}`}
                    onclick={(event) => (event.preventDefault(), goTo(id))}
                  >
                    {text}
                  </Link>
                </li>
              {/each}
            </ul>
          </AlertDescription>
        </Alert>
      </div>
    {/if}
    {#each FIELDS as { id, label } (id)}
      <Field
        {label}
        error={tried ? wrong.find((one) => one.id === id)?.text : undefined}
      >
        <Input
          id={`project-${id}`}
          value={values[id]!}
          onChange={(next) => {
            values = { ...values, [id]: next };
          }}
        />
      </Field>
    {/each}
    <Stack direction="row" justify="end">
      <Button type="submit" variant="primary">Make the project</Button>
    </Stack>
  </Stack>
</form>
