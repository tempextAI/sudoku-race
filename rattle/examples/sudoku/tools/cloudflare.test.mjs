import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build } from '../cloudflare/build.mjs';
import worker from '../cloudflare/worker.mjs';
import { validate } from './reference.mjs';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sudoku-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = await build(dir);
  const calls = [];
  const service = port => ({ fetch(req) {
    assert.equal(req.headers.get('Cookie'), null);
    assert.equal(req.headers.get('Origin'), null);
    assert.equal(req.redirect, 'manual');
    const url = new URL(req.url);
    assert.equal(url.pathname, '/solve');
    calls.push(port);
    return fetch(`http://127.0.0.1:${port}/solve${url.search}`, { signal: req.signal });
  } });
  const env = { ...config.vars, RUST: service(8081), RATTLE: service(8080), LIMIT: { limit: () => ({ success: true }) } };
  const request = (path, init) => worker.fetch(new Request(`https://sudoku.invalid${path}`, init), env);
  return { dir, env, calls, request };
}

test('Cloudflare assets contain the shared script, its CSP hash, social card and measured CSV', async t => {
  const { dir } = await fixture(t);
  const assets = join(dir, 'assets');
  assert.deepEqual((await readdir(assets)).sort(), ['_headers', 'index.html', 'race.png', 'samples.csv']);
  const html = await readFile(join(assets, 'index.html'), 'utf8');
  const script = html.split('<script>')[1].split('</script>')[0];
  const page = await readFile(new URL('../ui/page.rs', import.meta.url), 'utf8');
  assert.equal(script, page.split('<script>')[1].split('</script>')[0]);
  const hash = createHash('sha256').update(script).digest('base64');
  assert.ok((await readFile(join(assets, '_headers'), 'utf8')).includes(`script-src 'sha256-${hash}'`));
  assert.match(html, /property="og:image" content="https:\/\/sudoku.invalid\/race.png"/);
  assert.doesNotMatch(html, /<option>1000/);
  const card = await readFile(join(assets, 'race.png'));
  assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);
  assert.deepEqual(await readFile(join(assets, 'samples.csv')), await readFile(new URL('../samples.csv', import.meta.url)));
  await writeFile(join(assets, 'private.txt'), 'test');
  await assert.rejects(build(dir), /Unexpected public asset/);
});

test('release builds require distinct services and use GitHub file links for the method', async t => {
  const { dir } = await fixture(t);
  const settings = {
    DEMO_URL: 'https://sudoku.example.org', SOURCE_URL: 'https://github.com/example/fork/tree/main/rattle/examples/sudoku',
    RUST_ID: randomUUID(), RATTLE_ID: randomUUID(),
  };
  await assert.rejects(build(dir, { ...settings, RATTLE_ID: settings.RUST_ID }));
  await assert.rejects(build(dir, { ...settings, RATTLE_ID: 'preview-rattle' }));
  await assert.rejects(build(dir, { ...settings, DEMO_URL: 'https://sudoku.invalid' }));
  for (const host of ['localhost', '127.0.0.1', '-a.example.org', 'a..example.org', 'a.workers.dev', 'sudoku.example.org.']) {
    await assert.rejects(build(dir, { ...settings, DEMO_URL: `https://${host}` }), host);
  }
  const config = await build(dir, settings);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.routes, [{ pattern: 'sudoku.example.org', custom_domain: true }]);
  assert.deepEqual(config.vpc_services.map(s => s.service_id), [settings.RUST_ID, settings.RATTLE_ID]);
  const html = await readFile(join(dir, 'assets/index.html'), 'utf8');
  assert.ok(html.includes(`${settings.SOURCE_URL.replace('/tree/', '/blob/')}/MEASUREMENTS.md`));
  assert.ok(html.includes(`${settings.DEMO_URL}/race.png`));
  assert.doesNotMatch(html, /\.invalid\//);
});

test('Worker sends the seven boards to the correct live binaries over separate bindings', async t => {
  const { request, env, calls } = await fixture(t);
  for (const engine of ['rust', 'rattle']) {
    for (const puzzle of env.PUZZLES) {
      const response = await request(`/api/${engine}/solve?p=${puzzle}&n=10&b=0&c=1`, {
        headers: { Origin: 'https://sudoku.invalid', Cookie: 'test=1' },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      const answer = await response.json();
      assert.equal(answer.engine, engine);
      assert.equal(answer.checked, true);
      assert.equal(answer.n, 10);
      if (puzzle === env.PUZZLES.at(-1)) assert.equal(answer.status, 'none');
      else validate(puzzle, answer.grid);
    }
    for (const flag of [0, 1]) {
      const r = await request(`/api/${engine}/solve?p=${env.PUZZLES[2]}&n=1&b=1&c=${flag}`);
      assert.equal((await r.json()).status, flag ? 'none' : 'solved');
    }
  }
  assert.deepEqual(calls, [...Array(9).fill(8081), ...Array(9).fill(8080)]);
});

test('Worker limits requests to the controls and handles busy or offline services', async t => {
  const { request, env, calls } = await fixture(t);
  const path = `/api/rust/solve?p=${env.PUZZLES[0]}`;
  const valid = `${path}&n=100&b=0&c=1`;
  for (const options of ['n=1000&b=0&c=1', 'n=10&b=1&c=0', 'n=1&b=0&c=0', 'n=1&b=0&c=1&n=100']) {
    assert.equal((await request(`${path}&${options}`)).status, 400);
  }
  assert.equal((await request(valid.replace(env.PUZZLES[0], '0'.repeat(81)))).status, 400);
  assert.equal((await request('/info')).status, 404);
  assert.equal((await request(valid, { method: 'POST' })).status, 405);
  assert.equal((await request(valid, { headers: { Origin: 'https://example.org' } })).status, 403);
  env.LIMIT.limit = () => ({ success: false });
  assert.equal((await request(valid)).status, 429);
  assert.equal(calls.length, 0);
  env.LIMIT.limit = () => ({ success: true });
  env.RUST.fetch = () => Response.redirect('https://example.org/');
  assert.equal((await request(valid)).status, 502);
  env.RUST.fetch = () => { throw new Error('offline'); };
  assert.equal((await request(valid)).status, 503);
});
