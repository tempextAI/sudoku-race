import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const text = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('reported ranges and medians use all 12 measured pairs in every group', async () => {
  const puzzles = [...(await text('ui/page.rs')).matchAll(/\['([^']+)', '\d{81}'\]/g)].slice(0, 6);
  const [header, ...lines] = (await text('samples.csv')).trim().split('\n');
  assert.equal(header, 'puzzle,checked,attempts,phase,pair,first,rust_us_total,rattle_us_total');
  assert.equal(lines.length, 168);
  const table = (await text('MEASUREMENTS.md')).split('\n').filter(line => /^\| .* \| \d+ \|/.test(line));
  assert.equal(table.length, 6);
  for (const [i, [, puzzle]] of puzzles.entries()) {
    const attempts = [1000, 1000, 20, 1000, 50, 10][i];
    const row = [puzzle, attempts];
    const samples = { true: [[], []], false: [[], []] };
    const orderCounts = new Map();
    for (let j = 0; j < 14; j++) {
      const round = lines.splice(0, 2).map(line => line.split(','));
      assert.deepEqual(round.map(fields => fields[1]).sort(), ['false', 'true']);
      if (j >= 2) {
        const key = `${round[0][1]}:${round[0][5]}`;
        orderCounts.set(key, (orderCounts.get(key) ?? 0) + 1);
      }
      for (const fields of round) {
        const checked = fields[1] === 'true';
        const first = (i + Number(checked) + j) % 2 ? 'rattle' : 'rust';
        assert.deepEqual(fields.slice(0, 6), [puzzle, String(checked), String(attempts), j < 2 ? 'warmup' : 'sample', String(j + 1), first]);
        assert.equal(fields.length, 8);
        for (const engine of [0, 1]) {
          const total = Number(fields[6 + engine]);
          assert.ok(Number.isSafeInteger(total) && total > 0);
          if (j >= 2) samples[checked][engine].push(total);
        }
      }
    }
    assert.deepEqual([...orderCounts.values()], [3, 3, 3, 3]);
    for (const checked of [true, false]) {
      for (const values of samples[checked]) {
        values.sort((a, b) => a - b);
        const median = (values[5] + values[6]) / (2 * attempts);
        row.push(`${median} [${values[0] / attempts}–${values[11] / attempts}]`);
      }
    }
    assert.equal(table[i], `| ${row.join(' | ')} |`);
  }
  assert.equal(lines.length, 0);
});
