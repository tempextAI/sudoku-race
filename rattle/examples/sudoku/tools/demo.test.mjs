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
  replaceChildren(...nodes) {
    this.textContent = nodes.map(node => typeof node === 'string' ? node : node.textContent).join('');
  }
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
  const requests = [], countdown = [], paired = [], frames = [];
  const context = vm.createContext({
    document, Option: Element, location: new URL(base), AbortSignal, performance: simulation?.clock ?? performance,
    requestAnimationFrame: fn => frames.push(fn),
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
    // A queued frame can run after the response has been painted.
    for (const frame of frames.splice(0)) frame();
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
  for (const id of ['#rust', '#rattle']) assert.equal($(id).querySelector('.clock').textContent, '1.5 µs/attempt');
  mode('race');
  await run();
  assert.match($('#headline').textContent, /Invalid answer/);
  await run();
  assert.match($('#headline').textContent, /Server error/);
  assert.equal($('#rattle').querySelector('.clock').textContent, '—');
});

test('primary time, winner and history agree when the faster server finishes the round trip last', async () => {
  let now = 0;
  const { $, mode, run } = demo({
    clock: { now: () => now },
    fetch(url) {
      const rust = url.port === '8081';
      const body = {
        engine: rust ? 'rust' : 'rattle', checked: true, status: 'solved',
        n: Number(url.searchParams.get('n')), micros: rust ? 150 : 250,
        grid: '812753649943682175675491283154237896369845721287169534521974368438526917796318452',
      };
      return new Promise(resolve => {
        const ready = () => {
          now += rust ? 2 : 4;
          resolve({ ok: true, text: async () => JSON.stringify(body) });
        };
        if (rust) setImmediate(ready); else queueMicrotask(ready);
      });
    },
  });
  await run();
  assert.equal($('#headline').textContent, 'Rattle wins by 2.0 ms');
  const race = $('#history').children[0];
  mode('bench');
  $('#repeat').value = '100';
  await run();
  assert.equal($('#headline').textContent, 'Rust · lower average this batch');
  for (const [i, id, avg, trip] of [[3, '#rust', '1.5 µs/attempt', '6.0 ms'], [4, '#rattle', '2.5 µs/attempt', '4.0 ms']]) {
    assert.equal(race.children[i].textContent, trip);
    assert.equal($('#history').children[0].children[i].textContent, avg);
    assert.equal($(id).querySelector('.clock').textContent, avg);
    assert.equal($(id).querySelector('.stats').textContent, `Server: ${avg} · Round trip: ${trip} · Checker on`);
  }
});

test('race and benchmark compare checked answers; clock precision is 0.1 ms', async () => {
  const { $, mode, run } = demo();
  assert.deepEqual(await run(), ['0:1:1', '0:1:1']);
  for (const [i, id] of [[3, '#rust'], [4, '#rattle']]) {
    const time = $(id).querySelector('.clock').textContent;
    assert.match(time, /^\d+\.\d ms$/);
    assert.equal($('#history').children[0].children[i].textContent, time);
    assert.ok($(id).querySelector('.stats').textContent.startsWith(`Round trip: ${time} · Server: `));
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

test('Bug hunt distinguishes box conflicts from checked refusals with all four settings', async () => {
  const { $, mode, run } = demo();
  mode('bug');
  for (const [rust, rattle] of [[false, true], [true, false], [false, false], [true, true]]) {
    $('#rust-check').checked = rust;
    $('#rattle-check').checked = rattle;
    assert.deepEqual(await run(), [rust, rattle].map(on => `1:${Number(on)}:1`));
    const row = $('#history').children[0].children;
    assert.match($('#headline').textContent, rust && rattle ? /Both checkers on/ : /Bug found/);
    assert.equal(row[5].textContent, $('#headline').textContent);
    for (const [id, checked, column] of [['#rust', rust, 3], ['#rattle', rattle, 4]]) {
      const side = $(id);
      assert.match(side.querySelector('.verdict').textContent, checked ? /No grid returned/ : /47 cells with box conflicts/);
      assert.equal(side.querySelector('.grid').children.filter(c => c.className === 'clash').length, checked ? 0 : 47);
      assert.equal(side.querySelector('.place').textContent, '');
      assert.equal(row[column].textContent, side.querySelector('.clock').textContent + (checked ? '\nNo grid' : '\nBox conflicts'));
    }
  }
});

test('Marathon resets both checkers and counts the rejection test as a passed lap', async () => {
  const { $, mode, run } = demo();
  mode('bug');
  $('#rattle-check').checked = false;
  mode('marathon');
  const history = $('#history');
  let laps = 0;
  history.prepend = row => {
    history.children.unshift(row);
    const times = ['#rust', '#rattle'].map(id => $(id).querySelector('.clock').textContent);
    assert.deepEqual(row.children.slice(3, 5).map(cell => cell.textContent), times);
    for (const time of times) assert.match(time, /^\d+\.\d ms$/);
    if (++laps === 7) {
      assert.equal(row.children[5].textContent, 'Passed · both rejected the duplicate 5s');
      return;
    }
    const [rust, rattle] = times.map(parseFloat);
    const expected = rust === rattle ? 'Tie at timer precision'
      : `${rust < rattle ? 'Rust' : 'Rattle'} wins by ${Math.abs(rust - rattle).toFixed(1)} ms`;
    assert.equal(row.children[5].textContent, expected);
  };
  assert.deepEqual(await run(), Array(14).fill('0:1:1'));
  assert.equal(history.children.length, 7);
  assert.equal($('#headline').textContent, 'Marathon passed · 6 solved, 1 correctly rejected by both');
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

test('Broken highlights the two 5s and counts both rejections as success in every selectable mode', async () => {
  const { $, mode, run } = demo();
  $('#puzzle').value = '6';
  $('#repeat').value = '100';
  for (const name of ['race', 'bench', 'bug']) {
    mode(name);
    assert.match($('#mode-note').textContent, /two 5s in row 1/);
    await run();
    const row = $('#history').children[0].children;
    assert.equal($('#headline').textContent, 'Passed · both rejected the duplicate 5s');
    assert.equal(row[5].textContent, $('#headline').textContent);
    for (const [column, id] of [[3, '#rust'], [4, '#rattle']]) {
      const side = $(id);
      assert.equal(side.querySelector('.place').textContent, '');
      assert.equal(side.querySelector('.verdict').textContent, 'Passed · duplicate 5s rejected');
      assert.equal(row[column].textContent, side.querySelector('.clock').textContent);
      const cells = side.querySelector('.grid').children;
      assert.deepEqual(cells.filter(c => c.className === 'clash'), cells.slice(0, 2));
      assert.match(cells[0]['aria-label'], /conflict 5/);
    }
  }
  $('#puzzle').value = '2';
  $('#puzzle').change();
  assert.match($('#mode-note').textContent, /3×3/);
  assert.ok($('#rust').querySelector('.grid').children.every(c => c.className !== 'clash'));
});

test('a malformed refusal or an unexpected grid cannot pass a rejection test', async () => {
  let status = 'none';
  const { $, mode, run } = demo({
    fetch(url) {
      const rust = url.port === '8081';
      const body = { engine: rust ? 'rust' : 'rattle', status: 'none', checked: url.searchParams.get('c') === '1', n: 1, micros: 0 };
      if (rust) Object.assign(body, { status, grid: '1'.repeat(81) });
      return { ok: true, text: async () => JSON.stringify(body) };
    },
  });
  $('#puzzle').value = '6';
  await run();
  assert.match($('#headline').textContent, /Server error/);
  status = 'solved';
  await run();
  assert.match($('#headline').textContent, /Invalid answer/);
  $('#puzzle').value = '2';
  mode('bug');
  await run();
  assert.match($('#headline').textContent, /Invalid answer/);
});
