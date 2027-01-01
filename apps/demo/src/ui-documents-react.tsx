/** A phone number, a signature and a QR code, React. */
import { Button, Field, Form, Input, Link } from '@flowact/ui-react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PhoneNumber } from './outside/PhoneNumber.tsx';
import { qrImage, webAddress } from './outside/qr.ts';
import { SignatureBox } from './outside/SignatureBox.tsx';
import { mountPage } from './ui-basics-setup.ts';
import { ADDRESS, PREFERRED, sent } from './ui-documents-setup.ts';

function Page() {
  const [off, setOff] = useState(false);
  const [text, setText] = useState(ADDRESS);
  const address = webAddress(text);
  const code = address && qrImage(address);
  return (
    <main className="ui-documents">
      <section id="receipt">
        <h2>Receipt of a delivery</h2>
        <Form onSubmit={sent} aria-label="Receipt">
          <PhoneNumber label="Phone" name="phone" country="KR" preferred={PREFERRED} required disabled={off} />
          <Field label="Signature" name="signature" description="Draw in the box, or type your name under it." required disabled={off}><SignatureBox /></Field>
          <Button type="submit" variant="primary">Send</Button>
          <Button type="reset">Reset</Button>
          <Button onPress={() => setOff(!off)}>Turn off</Button>
        </Form>
      </section>
      <section id="qr">
        <h2>A QR code</h2>
        <Field label="Address" error={address ? undefined : 'Enter a full web address, such as https://example.com.'}><Input value={text} onChange={setText} /></Field>
        {address && (
          <div className="qr">
            {code && <img src={code} alt="QR code of the address beside it" />}
            <Link href={address}>{address}</Link>
          </div>
        )}
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
