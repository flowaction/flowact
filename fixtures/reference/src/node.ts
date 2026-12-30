// Node-only: reads the contract fixtures from disk. Kept out of the "." entry so the browser demo never pulls in node:fs.
import { readFileSync } from 'node:fs';

const root = new URL('../../contracts/', import.meta.url);

export function readFixture(service: 'jira' | 'clickup' | 'monday' | 'asana', file: string): any {
  return JSON.parse(readFileSync(new URL(`${service}/${file}`, root), 'utf8'));
}
