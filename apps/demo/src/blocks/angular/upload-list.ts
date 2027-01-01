import { Component, computed, effect, signal } from '@angular/core';
import { Button, type FileStatus, FileUpload, Stack, Text } from '@flowact/ui-angular';

const SAMPLE = [
  ['offer.pdf', 240_000],
  ['west-side.jpg', 1_900_000],
  ['dates.csv', 12_000],
] as const;

/** Each file with how far it is, and a second try for the one that failed. */
@Component({
  selector: 'app-upload-list',
  imports: [Button, FileUpload, Stack, Text],
  template: `
    <div fsStack [gap]="3">
      <fs-file-upload
        multiple
        [maxSize]="5_000_000"
        description="Up to 5 MB each"
        [(value)]="files"
        [fileStatus]="fileStatus()"
        [aria]="{ 'aria-label': 'Papers' }"
      />
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        @if (files().length) {
          <p fsText tone="muted" size="sm" role="status">
            {{ text() }} of {{ files().length }} sent
          </p>
        } @else {
          <button fsButton (press)="tryItWith()">Try it with three files</button>
        }
        @if (broken().length > 0) {
          <button fsButton size="sm" (press)="failed.set([])">
            Try {{ broken().length }} again
          </button>
        }
      </div>
    </div>
  `,
})
export class UploadList {
  protected readonly files = signal<readonly File[]>([]);
  protected readonly sent = signal<Readonly<Record<string, number>>>({});
  protected readonly failed = signal<readonly string[]>(['west-side.jpg']);
  protected readonly waiting = computed(() =>
    this.files().some(
      (file) =>
        !this.failed().includes(file.name) && (this.sent()[file.name] ?? 0) < 100
    )
  );
  protected readonly fileStatus = computed(() => {
    const lost = new Set(this.failed());
    const parts = new Map(Object.entries(this.sent()));
    return ({ name }: File): FileStatus =>
      lost.has(name)
        ? { state: 'error', detail: 'The connection was lost' }
        : (parts.get(name) ?? 0) < 100
          ? { progress: parts.get(name) ?? 0 }
          : { state: 'done' };
  });
  protected readonly broken = computed(() =>
    this.files().filter(({ name }) => this.failed().includes(name))
  );
  protected readonly text = computed(
    () => this.files().filter(({ name }) => this.sent()[name] === 100).length
  );
  protected readonly tryItWith = () => {
    this.files.set(
      SAMPLE.map(([name, size]) => new File([new Uint8Array(size)], name))
    );
  };

  constructor() {
    // Stands in for the requests of your app: each file moves on a little.
    effect((onCleanup) => {
      this.files();
      this.failed();
      if (!this.waiting()) return;
      const timer = setInterval(() => {
        this.sent.update((now) =>
          Object.fromEntries(
            this.files().map(({ name }) => [
              name,
              this.failed().includes(name) ? 0 : Math.min(100, (now[name] ?? 0) + 14),
            ])
          )
        );
      }, 250);
      onCleanup(() => clearInterval(timer));
    });
  }
}
