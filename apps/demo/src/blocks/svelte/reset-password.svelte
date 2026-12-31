<!-- Three small steps back into an account: the address, the mail, and a new password. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Field,
    Form,
    Input,
    Stack,
  } from '@flowact/ui-svelte';

  let step = $state(0);
  let email = $state('');
  let one = $state('');
  let two = $state('');
  const short = $derived(one.length > 0 && one.length < 10);
  const differ = $derived(two.length > 0 && one !== two);
</script>

<Card style="max-inline-size: 400px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">
      {['Forgot your password?', 'Look at your mail', 'A new password', 'That worked'][
        step
      ]}
    </CardTitle>
    <CardDescription role="status">
      {[
        'We send you a link.',
        `If ${email} has an account, a link is there.`,
        'At least 10 characters.',
        'You can sign in with it now.',
      ][step]}
    </CardDescription>
  </CardHeader>
  <CardContent>
    {#if step === 0}
      <Form
        onSubmit={() => {
          step = 1;
        }}
      >
        <Stack gap={4}>
          <Field label="Email" required>
            <Input
              type="email"
              autocomplete="email"
              value={email}
              onChange={(next: string) => {
                email = next;
              }}
            />
          </Field>
          <Button type="submit" variant="primary">Send the link</Button>
        </Stack>
      </Form>
    {/if}
    {#if step === 1}
      <Stack gap={3}>
        <Button
          variant="primary"
          onPress={() => {
            step = 2;
          }}
        >
          Open the link
        </Button>
        <Button
          variant="ghost"
          onPress={() => {
            step = 0;
          }}
        >
          Another address
        </Button>
      </Stack>
    {/if}
    {#if step === 2}
      <Form
        onSubmit={() => {
          if (one.length >= 10 && one === two) step = 3;
        }}
      >
        <Stack gap={4}>
          <Field
            label="New password"
            required
            error={short ? `${10 - one.length} more characters` : undefined}
          >
            <Input
              type="password"
              autocomplete="new-password"
              value={one}
              onChange={(next: string) => {
                one = next;
              }}
            />
          </Field>
          <Field
            label="Once more"
            required
            error={differ ? 'The two are not the same' : undefined}
          >
            <Input
              type="password"
              autocomplete="new-password"
              value={two}
              onChange={(next: string) => {
                two = next;
              }}
            />
          </Field>
          <Button type="submit" variant="primary">Keep it</Button>
        </Stack>
      </Form>
    {/if}
    {#if step === 3}
      <Button
        variant="primary"
        onPress={() => {
          step = 0;
          one = '';
          two = '';
        }}
      >
        Sign in
      </Button>
    {/if}
  </CardContent>
</Card>
