// A Server Component: it has no 'use client' and draws the kit's Button itself. A page passes no function to the
// browser, so its own button submits a form, and the one with onPress stands in a client component.
import { Button } from 'flowact/react';
import { Counter } from './counter';

export default function Page() {
  return (
    <main>
      <form><input type="hidden" name="sent" value="yes" /><Button type="submit" variant="primary">Send</Button></form>
      <Counter />
    </main>
  );
}
