// Run with node --test tools/demo.test.mjs while both servers are running.
// Exercise the embedded script against the actual APIs without a browser or npm packages.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { connect } from 'node:net';
import test from 'node:test';
import vm from 'node:vm';

const base = 'http://127.0.0.1:8080';
const source = await readFile(new URL('../ui/page.rs', import.meta.url), 'utf8');
const html = source.split('r##"')[1].split('"##;')[0];
assert.equal(await (await fetch(base)).text(), html);
assert.equal(await (await fetch('http://127.0.0.1:8081')).text(), html);
const script = html.split('<script>')[1].split('</script>')[0];

// Only model the DOM operations the inline script needs; skip countdown waits and painting.
class Element {
  children = [];
  nodes = new Map();
  style = {};
  addEventListener(event, fn) { this[event] = fn; }
  setAttribute(key, value) { this[key] = value; }
  appendChild(el) { this.children.push(el); }
  add(el) { this.appendChild(el); }
  prepend(el) { this.children.unshift(el); }
  querySelector(s) {
    if (!this.nodes.has(s)) this.nodes.set(s, new Element());
    return this.nodes.get(s);
  }
}

function demo(simulation) {
  const document = new Element();
  const $ = s => document.querySelector(s);
  const tabs = ['race', 'bug', 'bench', 'marathon'].map(mode => Object.assign(new Element(), { dataset: { mode } }));
  document.querySelectorAll = s => s === '.tabs button' ? tabs : [...tabs, $('#go'), $('#puzzle'), $('#repeat')];
  document.createElement = () => new Element();
  for (const id of ['rust-check', 'rattle-check']) {
    $(`#${id}`).checked = html.includes(`id="${id}" checked`);
  }
  $('#repeat').value = '1';
  const requests = [], countdown = [], paired = [];
  const context = vm.createContext({
    document, Option: Element, location: new URL(base), AbortSignal, performance: simulation?.clock ?? performance,
    requestAnimationFrame: () => {},
    setTimeout(fn, ms) {
      if ($('#countdown').style.display === 'grid') countdown.push([$('#countdown').textContent, ms]);
      queueMicrotask(fn);
    },
    fetch(url, options) {
      requests.push(new URL(url));
      if (requests.length % 2) queueMicrotask(() => paired.push(requests.length % 2 === 0));
      if (simulation) return simulation.fetch(new URL(url), $);
      return fetch(url, options);
    },
  });
  vm.runInContext(script, context);
  function mode(name) { tabs.find(t => t.dataset.mode === name).click(); }
  async function run() {
    requests.length = countdown.length = paired.length = 0;
    const finished = $('#go').click();
    assert.ok(tabs.every(t => t.disabled), 'lock mode during countdown');
    assert.ok($('#puzzle').disabled);
    const clues = id => $(id).querySelector('.grid').children.map(c => c.textContent || '0').join('');
    assert.equal(clues('#rust'), clues('#rattle'));
    assert.equal(clues('#rust').length, 81);
    assert.equal(requests.length, 0, 'no solving before the countdown');
    await finished;
    assert.ok(!$('#go').disabled);
    assert.deepEqual(countdown, [[3, 1000], [2, 1000], [1, 1000]]);
    assert.ok(requests.length >= 2);
    assert.ok(paired.every(Boolean), 'both requests must start in the same event-loop turn');
    for (let i = 0; i < requests.length; i += 2) {
      const [a, b] = requests.slice(i, i + 2);
      assert.notEqual(a.port, b.port);
      for (const key of ['p', 'n', 'b']) assert.equal(a.searchParams.get(key), b.searchParams.get(key));
    }
    const settings = [];
    for (let i = 0; i < requests.length; i += 2) {
      const pair = requests.slice(i, i + 2).sort((a, b) => b.port - a.port);
      for (const u of pair) settings.push(['b', 'c', 'n'].map(k => u.searchParams.get(k)).join(':'));
    }
    return settings;
  }
  return { $, mode, run };
}

test('capture both times before drawing; alternate the first request without swapping results', async () => {
  const order = [];
  let now = 0;
  const grid = '812753649943682175675491283154237896369845721287169534521974368438526917796318452';
  const earlyPaint = [];
  const { $, mode, run } = demo({
    clock: { now: () => now },
    fetch(url, find) {
      const engine = url.port === '8081' ? 'rust' : 'rattle';
      order.push(engine);
      const round = Math.floor((order.length - 1) / 2);
      const first = round % 2 === 0 ? 'rattle' : 'rust';
      const n = Number(url.searchParams.get('n'));
      const micros = engine === 'rust' ? 150 : 250;
      const body = { engine, grid, checked: true, micros, n, status: 'solved' };
      if (round === 2) body.micros = engine === 'rust' ? 150 : 151;
      if (round === 3 && engine === 'rust') body.grid = '0'.repeat(81);
      if (round === 4 && engine === 'rattle') body.engine = 'rust';
      return new Promise(resolve => {
        const ready = () => {
          if (engine !== first) earlyPaint.push(find(`#${first}`).querySelector('.verdict').textContent);
          now += engine === first ? 4 : 2;
          resolve({ ok: true, json: async () => body, text: async () => JSON.stringify(body) });
        };
        if (engine === first) queueMicrotask(ready); else setImmediate(ready);
      });
    },
  });
  await run();
  assert.equal($('#headline').textContent, 'Rattle wins by 2.0 ms');
  assert.deepEqual(earlyPaint, ['Solving…']);
  await run();
  assert.equal($('#headline').textContent, 'Rust wins by 2.0 ms');
  assert.deepEqual(order.slice(2), order.slice(0, 2).reverse());
  mode('bench');
  $('#repeat').value = '100';
  await run();
  assert.match($('#headline').textContent, /Tie/);
  mode('race');
  await run();
  assert.match($('#headline').textContent, /Invalid answer/);
  await run();
  assert.match($('#headline').textContent, /Server error/);
});

test('race and benchmark compare checked answers; clock precision is 0.1 ms', async () => {
  const { $, mode, run } = demo();
  assert.deepEqual(await run(), ['0:1:1', '0:1:1']);
  for (const id of ['#rust', '#rattle']) {
    assert.match($(id).querySelector('.clock').innerHTML, /^\d+\.\d<small> ms/);
    assert.match($(id).querySelector('.verdict').textContent, /Solved/);
  }
  const solved = id => $(id).querySelector('.grid').children.map(cell => cell.textContent).join('');
  assert.match(solved('#rust'), /^[1-9]{81}$/);
  assert.equal(solved('#rust'), solved('#rattle'));
  assert.match($('#headline').textContent, /wins by|Tie/);
  mode('bench');
  $('#repeat').value = '10';
  assert.deepEqual(await run(), ['0:1:10', '0:1:10']);
});

test('bug hunt can reverse the checkers; marathon resets both and records seven laps', async () => {
  const { $, mode, run } = demo();
  mode('bug');
  assert.deepEqual(await run(), ['1:0:1', '1:1:1']);
  assert.match($('#rust').querySelector('.verdict').textContent, /Wrong/);
  assert.match($('#rattle').querySelector('.verdict').textContent, /Refused/);
  assert.equal($('#rust').querySelector('.place').textContent, '');
  $('#rust-check').checked = true;
  $('#rattle-check').checked = false;
  assert.deepEqual(await run(), ['1:1:1', '1:0:1']);
  assert.match($('#rattle').querySelector('.verdict').textContent, /Wrong/);
  mode('marathon');
  assert.deepEqual(await run(), Array(14).fill('0:1:1'));
  assert.equal($('#history').children.length, 9);
  assert.match($('#headline').textContent, /6 .*1 /);
});

test('an idle browser connection does not delay either backend', async () => {
  for (const [port, engine] of [[8080, 'rattle'], [8081, 'rust']]) {
    const idle = connect(port, '127.0.0.1');
    try {
      await once(idle, 'connect');
      const response = await fetch(`http://127.0.0.1:${port}/info`, { signal: AbortSignal.timeout(1500) });
      assert.equal((await response.json()).engine, engine);
    } finally {
      idle.destroy();
    }
  }
});

async function rawResponse(port, first, rest = '') {
  const socket = connect(port, '127.0.0.1');
  try {
    const signal = AbortSignal.timeout(2000);
    await once(socket, 'connect', { signal });
    socket.setEncoding('utf8');
    let text = '';
    socket.on('data', chunk => { text += chunk; });
    const ended = once(socket, 'end', { signal });
    socket.write(first);
    if (rest) setImmediate(() => socket.write(rest));
    await ended;
    return text;
  } finally {
    socket.destroy();
  }
}

for (const [port, engine] of [[8080, 'rattle'], [8081, 'rust']]) {
  test(`${engine}: respond to the first complete head and close`, async () => {
    const first = 'GET /info HTTP/1.1\r\nOrigin: http://localhost:8080\r\n\r\n';
    const next = 'GET / HTTP/1.1\r\nOrigin: https://example.org\r\n\r\n';
    for (const response of [
      await rawResponse(port, first + 'extra'),
      await rawResponse(port, first + next),
      await rawResponse(port, first.slice(0, -2), '\r\nextra'),
    ]) {
      assert.match(response, /^HTTP\/1\.1 200 OK/);
      assert.match(response, /Access-Control-Allow-Origin: http:\/\/localhost:8080\r\n/);
      assert.equal(response.split('HTTP/1.1').length, 2);
      assert.deepEqual(JSON.parse(response.split('\r\n\r\n')[1]), { engine });
    }
  });

  test(`${engine}: parse the request line separately from Origin`, async () => {
    const response = await rawResponse(port, 'Origin: https://example.org\r\n\r\n');
    assert.match(response, /^HTTP\/1\.1 400 Bad Request/);
  });
}

test('contradictory clues never win', async () => {
  const { $, run } = demo();
  $('#puzzle').value = '6';
  await run();
  assert.match($('#headline').textContent, /No valid pair · no winner/);
  for (const id of ['#rust', '#rattle']) assert.equal($(id).querySelector('.place').textContent, '');
});
