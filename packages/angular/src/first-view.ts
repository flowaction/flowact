/** Puts the table of a server render with `firstView` into the view's host. Not called in a browser. */
export function writeFirstView(host: HTMLElement, html: string): void {
  host.innerHTML = html;
}
