// Usage: node tools/bench.mjs > my-samples.csv.
// Standard output contains every batch, including warm-ups. The summary goes to stderr.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validate } from './reference.mjs';

const source = await readFile(new URL('../ui/page.rs', import.meta.url), 'utf8');
const cases = [...source.matchAll(/\['([^']+)', '(\d{81})'\]/g)];
assert.equal(cases.length, 7);
assert.match(cases.pop()[1], /^Broken/); // Negative control, tested separately.
const batchSizes = [1000, 1000, 20, 1000, 50, 10];
const ports = { rust: 8081, rattle: 8080 };
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return (sorted[mid - 1] + sorted[mid]) / 2;
};

async function measure(engine, puzzle, n, checked) {
  const url = `http://127.0.0.1:${ports[engine]}/solve?p=${puzzle}&n=${n}&c=${Number(checked)}&b=0`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.ok(response.ok);
  const a = await response.json();
  assert.equal(a.engine, engine);
  assert.equal(a.n, n);
  assert.equal(a.checked, checked);
  assert.equal(a.status, 'solved');
  assert.ok(Number.isSafeInteger(a.micros) && a.micros > 0);
  validate(puzzle, a.grid);
  return a;
}

console.log('puzzle,checked,attempts,phase,pair,first,rust_us_total,rattle_us_total');
console.error('Puzzle | checked | Rust median [min,max] | Rattle median [min,max] (µs/attempt)');
for (const [index, [, name, puzzle]] of cases.entries()) {
  const n = batchSizes[index];
  let expected;
  const samples = { true: { rust: [], rattle: [] }, false: { rust: [], rattle: [] } };
  // Two warm-up rounds, then 12 measured. ABBA balances checker order against engine order.
  for (let round = 0; round < 14; round++) {
    const checkedFirst = [true, false, false, true][(round + index) % 4];
    for (const checked of [checkedFirst, !checkedFirst]) {
      const order = Object.keys(ports);
      if ((round + index + Number(checked)) % 2) order.reverse();
      const pair = {};
      for (const engine of order) {
        const a = await measure(engine, puzzle, n, checked);
        expected ??= a.grid;
        assert.equal(a.grid, expected);
        pair[engine] = a.micros;
        if (round >= 2) samples[checked][engine].push(a.micros / n);
      }
      console.log([name, checked, n, round < 2 ? 'warmup' : 'sample', round + 1, order[0], pair.rust, pair.rattle].join(','));
    }
  }
  const summary = times => `${Number(median(times).toFixed(4))} [${Math.min(...times)},${Math.max(...times)}]`;
  for (const checked of [true, false]) {
    console.error(`${name} | ${checked} | ${summary(samples[checked].rust)} | ${summary(samples[checked].rattle)}`);
  }
}
