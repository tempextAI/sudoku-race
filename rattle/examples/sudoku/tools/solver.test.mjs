// Differential checks against the actual release binaries, not a port of either solver.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from './reference.mjs';

const solved = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const easy = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const blank = '0'.repeat(81);

function permute(seed) {
  // Generate distinct completed boards by permuting digits, bands and columns inside each stack.
  let state = seed;
  function random(limit) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % limit;
  }
  function shuffle(values) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }
  const digits = shuffle([...'123456789']);
  const order = () => shuffle([0, 3, 6]).flatMap(k => shuffle([k, k + 1, k + 2]));
  const cols = order();
  const full = order().flatMap(y => cols.map(x => digits[Number(solved[9 * y + x]) - 1]));
  const partial = full.map(v => random(100) < seed % 55 ? '0' : v);
  return [full.join(''), partial.join('')];
}

for (const [engine, port] of [['rust', 8081], ['rattle', 8080]]) {
  const get = path => fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000) });
  async function json(path) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    return response.json();
  }
  const solve = (p, options = '') => json(`/solve?p=${p}${options}`);
  const check = async (p, g) => (await json(`/check?p=${p}&g=${g}`)).status;

  test(`${engine}: known answer, blank grid and 48 reproducible transformations`, async () => {
    const first = await solve(easy.replaceAll('0', '.'));
    assert.equal(first.engine, engine);
    assert.equal(first.checked, true);
    assert.equal(first.grid, solved);
    validate(blank, (await solve(blank)).grid);
    for (let seed = 1; seed <= 48; seed++) {
      const [full, partial] = permute(seed);
      validate(partial, full);
      assert.equal(await check(partial, full), 'valid');
      validate(partial, (await solve(partial)).grid);
      assert.equal((await solve(full)).grid, full);
      const i = seed % 81;
      const missing = full.slice(0, i) + '0' + full.slice(i + 1);
      assert.equal(await check(blank, missing), 'invalid');
    }
  });

  test(`${engine}: checker rejects changed clues and isolated unit violations`, async () => {
    const swap = (a, b) => b + a;
    const rows = solved.match(/.{9}/g);
    const columnsOnly = swap(rows[0][0], rows[0][1]) + solved.slice(2);
    const rowsOnly = rows[1][0] + solved.slice(1, 9) + rows[0][0] + solved.slice(10);
    const boxesOnly = [rows[3], rows[1], rows[2], rows[0], ...rows.slice(4)].join('');
    for (const grid of [rowsOnly, columnsOnly, boxesOnly]) {
      assert.equal(await check(blank, grid), 'invalid');
      assert.equal((await solve(grid)).status, 'none');
    }
    assert.equal(await check('1' + blank.slice(1), solved), 'invalid');
    // No immediate duplicate, but the blank at row 1 column 1 can only be 5, already in column 1.
    const impossible = '0' + solved.slice(1, 9) + '5' + blank.slice(10);
    assert.equal((await solve(impossible)).status, 'none');
  });

  test(`${engine}: reject contradictory givens even without the final checker`, async () => {
    assert.equal((await solve('1'.repeat(81), '&c=0')).status, 'none');
    for (const i of [5, 10, 36]) {
      const duplicate = '7' + blank.slice(1, i) + '7' + blank.slice(i + 1);
      assert.equal((await solve(duplicate)).status, 'none');
    }
  });

  test(`${engine}: only allow the two local demo origins`, async () => {
    for (const origin of ['http://localhost:8080', 'http://127.0.0.1:8081', 'https://example.org']) {
      const response = await fetch(`http://127.0.0.1:${port}/info`, { headers: { Origin: origin } });
      const local = origin.startsWith('http:');
      assert.equal(response.status, local ? 200 : 403);
      assert.equal(response.headers.get('access-control-allow-origin'), local ? origin : null);
    }
  });

  test(`${engine}: malformed options must not turn off checking or start a batch`, async () => {
    for (const field of ['c=', 'c=true', 'b=2', 'n=', 'n=-1', 'n=0', 'n=1x', 'n=1001', 'n=999999999999']) {
      assert.equal((await get(`/solve?p=${solved}&${field}`)).status, 400, field);
    }
    for (const p of [blank.slice(1), blank + '9', 'x' + blank.slice(1)]) {
      assert.equal((await get(`/solve?p=${p}`)).status, 400);
    }
    assert.equal((await get('/check?p=' + easy)).status, 400);
    assert.equal((await get('/not-found')).status, 404);
  });
}
