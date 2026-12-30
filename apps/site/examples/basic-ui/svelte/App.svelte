<script lang="ts">
  import { Button, DatePicker, Dialog, Field, FieldGroup, Form, Input, type FormValues } from 'flowact/svelte';

  let open = $state(false);
  let tasks = $state<string[]>([]);
  const add = ({ name, due }: FormValues) => {
    tasks.push(`${name}, due ${due}`);
    open = false;
  };
</script>

<Dialog title="New task" bind:open>
  {#snippet trigger(props)}
    <Button {...props} variant="primary">New task</Button>
  {/snippet}
  <Form onSubmit={add}>
    <FieldGroup>
      <Field label="Name" name="name" required><Input /></Field>
      <Field label="Due" name="due" required><DatePicker /></Field>
      <Button type="submit" variant="primary">Add</Button>
    </FieldGroup>
  </Form>
</Dialog>
<ul>
  {#each tasks as task (task)}<li>{task}</li>{/each}
</ul>
