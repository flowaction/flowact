<!-- A new account in one card: what is needed, and what happens after. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Checkbox,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Field,
    Form,
    Input,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const strong = (is: string) => is.length >= 10;

  let email = $state('');
  let word = $state('');
  let agreed = $state(false);
  let busy = $state(false);
  let sent = $state(false);
  const taken = $derived(email.trim().toLowerCase() === 'hana@example.com');
  $effect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      busy = false;
      sent = true;
    }, 900);
    return () => clearTimeout(timer);
  });
</script>

<Card style="max-inline-size: 400px; margin-inline: auto">
  {#if sent}
    <CardContent>
      <Empty style="margin-inline: auto">
        <EmptyTitle>Look at your mail</EmptyTitle>
        <EmptyDescription>
          We wrote to {email}. The link works for one hour.
        </EmptyDescription>
        <EmptyActions>
          <Button onPress={() => void toast('Sent again')}>Send it again</Button>
          <Button
            variant="ghost"
            onPress={() => {
              sent = false;
            }}
          >
            Another address
          </Button>
        </EmptyActions>
      </Empty>
    </CardContent>
  {:else}
    <CardHeader>
      <CardTitle as="h3">Make an account</CardTitle>
      <CardDescription>Free for thirty days. No card needed.</CardDescription>
    </CardHeader>
    <CardContent>
      <Form
        onSubmit={() => {
          busy = !taken && strong(word);
        }}
      >
        <Stack gap={4}>
          <Field label="Your name" name="name" required>
            <Input autocomplete="name" />
          </Field>
          <Field
            label="Email"
            required
            error={taken ? 'This address has an account. Sign in instead.' : undefined}
          >
            <Input
              type="email"
              autocomplete="email"
              value={email}
              onChange={(next: string) => {
                email = next;
              }}
            />
          </Field>
          <Field
            label="Password"
            required
            error={word && !strong(word)
              ? `${10 - word.length} more characters`
              : undefined}
            description="At least 10 characters"
          >
            <Input
              type="password"
              autocomplete="new-password"
              value={word}
              onChange={(next: string) => {
                word = next;
              }}
            />
          </Field>
          <Checkbox
            label="I have read the terms"
            required
            checked={agreed}
            onChange={(next: boolean) => {
              agreed = next;
            }}
          />
          <Button type="submit" variant="primary" loading={busy} disabled={!agreed}>
            Make the account
          </Button>
        </Stack>
      </Form>
    </CardContent>
  {/if}
</Card>
