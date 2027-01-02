/** A phone number, a signature and a QR code, Angular. */
import { Button, Field, Form, Input, Link } from '@flowact/ui-angular';
import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { PhoneNumber } from './outside/phone-angular.ts';
import { qrImage, webAddress } from './outside/qr.ts';
import { SignatureBox } from './outside/signature-angular.ts';
import { mountPage } from './ui-basics-setup.ts';
import { ADDRESS, PREFERRED, sent } from './ui-documents-setup.ts';

@Component({
  selector: 'fs-ui-documents',
  imports: [Button, Field, Form, Input, Link, PhoneNumber, SignatureBox],
  template: `<main class="ui-documents">
    <section id="receipt">
      <h2>Receipt of a delivery</h2>
      <form fsForm [onSubmit]="sent" aria-label="Receipt">
        <app-phone-number label="Phone" name="phone" country="KR" [preferred]="preferred" [required]="true" [disabled]="off()" />
        <fs-field label="Signature" name="signature" description="Draw in the box, or type your name under it." required [disabled]="off()"><app-signature /></fs-field>
        <button fsButton type="submit" variant="primary">Send</button>
        <button fsButton type="reset">Reset</button>
        <button fsButton (press)="off.set(!off())">Turn off</button>
      </form>
    </section>
    <section id="qr">
      <h2>A QR code</h2>
      <fs-field label="Address" [error]="address() ? undefined : 'Enter a full web address, such as https://example.com.'"><input fsInput [(value)]="text" /></fs-field>
      @if (address(); as to) {
        <div class="qr">
          @if (code(); as picture) {<img [src]="picture" alt="QR code of the address beside it" />}
          <a fsLink [href]="to">{{ to }}</a>
        </div>
      }
    </section>
  </main>`,
})
class PageComponent {
  readonly sent = sent;
  readonly preferred = PREFERRED;
  readonly off = signal(false);
  readonly text = signal(ADDRESS);
  readonly address = computed(() => webAddress(this.text()));
  readonly code = computed(() => this.address() && qrImage(this.address()!));
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
