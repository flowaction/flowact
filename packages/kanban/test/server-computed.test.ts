// Server-computed dates (fixtures/server-computed): the Kanban board places every record a server sends without
// touching its dates, and moving a card rewrites only that card's column and rank.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore } from '@flowact/data';
import { applyMove, deriveBoard, type BoardConfig } from '@flowact/kanban';
import { assertAsSent, COLUMNS, fullServer, getId, load, VARIANTS, type Item } from '../../../fixtures/server-computed/harness.ts';

const config: BoardConfig<Item> = { column: 'column', columns: COLUMNS.map((id) => ({ id, label: id })), rank: 'rank' };
const EDITED = 'r0508';

for (const variant of VARIANTS) {
  test(`${variant}: a full load keeps all 1,000 records, the board places each once, and a card move rewrites only that card's column and rank`, async () => {
    const records = load(variant);
    const store = createStore<Item>({ getId });
    const server = fullServer(records);
    const connection = connect(store, server.provider, { getId });
    await connection.ready;
    assertAsSent(records, store.get, 'after load');
    const version = store.version;
    const board = deriveBoard(store, config);
    assert.equal(store.version, version, 'drawing commits nothing');
    assertAsSent(records, store.get, 'after drawing');
    assert.deepEqual(board.cells.flat().flatMap((c) => c.ids).sort(), records.map(getId).sort(), 'each card once');

    const before = store.get(EDITED)!;
    const to = COLUMNS.find((c) => c !== before.column)!;
    const plan = board.planMove([EDITED], { column: to, index: 0 });
    assert.ok(plan.ok);
    const result = applyMove(store, plan);
    assert.ok(result.ok);
    assert.deepEqual(result.tx?.changes.map((c) => c.id), [EDITED]);
    const after = store.get(EDITED)!;
    assert.equal(after.column, to);
    assert.deepEqual({ ...after, column: before.column, rank: before.rank }, before, 'start, end, duration and every other field stay as sent');
    assertAsSent(records.filter((r) => r.id !== EDITED), store.get, 'cards the move leaves');
    await connection.idle();
    assert.deepEqual(server.saves, [[EDITED]]);
    connection.dispose();
  });
}
