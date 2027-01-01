<!-- A phone number, a signature and a QR code, Svelte. -->
<script lang="ts">
  import { Button, Field, Form, Input, Link } from '@flowact/ui-svelte';
  import PhoneNumber from './outside/PhoneNumber.svelte';
  import { qrImage, webAddress } from './outside/qr.ts';
  import SignatureBox from './outside/SignatureBox.svelte';
  import { ADDRESS, PREFERRED, sent } from './ui-documents-setup.ts';

  let off = $state(false);
  let text = $state(ADDRESS);
  const address = $derived(webAddress(text));
  const code = $derived(address && qrImage(address));
</script>

<main class="ui-documents">
  <section id="receipt">
    <h2>Receipt of a delivery</h2>
    <Form onSubmit={sent} aria-label="Receipt">
      <PhoneNumber label="Phone" name="phone" country="KR" preferred={PREFERRED} required disabled={off} />
      <Field label="Signature" name="signature" description="Draw in the box, or type your name under it." required disabled={off}><SignatureBox /></Field>
      <Button type="submit" variant="primary">Send</Button>
      <Button type="reset">Reset</Button>
      <Button onPress={() => (off = !off)}>Turn off</Button>
    </Form>
  </section>
  <section id="qr">
    <h2>A QR code</h2>
    <Field label="Address" error={address ? undefined : 'Enter a full web address, such as https://example.com.'}><Input value={text} onChange={(next) => (text = next)} /></Field>
    {#if address}
      <div class="qr">
        {#if code}<img src={code} alt="QR code of the address beside it" />{/if}
        <Link href={address}>{address}</Link>
      </div>
    {/if}
  </section>
</main>
