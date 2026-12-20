//! The two servers share only this static page. Each /solve request goes to its own backend.
pub const PAGE: &str = r##"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sudoku race · Rust vs Rattle</title>
<link rel="icon" href="data:,">
<style>
  :root {
    color-scheme: light dark;
    --paper: #eef3f6; --board: #fff; --ink: #14233e; --dim: #495a72; --rule: #c6d1de;
    --rust: #ad401f; --rattle: #086967; --action: #244ac2; --bad: #b4193d; --alert: #ffe1e6;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --paper: #101826; --board: #182438; --ink: #f1f5ff; --dim: #b8c5dc; --rule: #41526e;
      --rust: #ff9d74; --rattle: #6fdfce; --action: #345bd4; --bad: #ffb4c3; --alert: #682a3e;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.4 system-ui, sans-serif; }
  main { width: min(100% - 32px, 980px); margin: 22px auto 40px; }
  header, .controls, .lane, .status, .tabs, #checks { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  header, .lane, .status { justify-content: space-between; }
  h1, h2, p { margin: 0; }
  h1 { font-size: clamp(25px, 4vw, 36px); letter-spacing: -.04em; }
  h2 { font-size: clamp(18px, 3vw, 26px); letter-spacing: -.025em; }
  button, select { font: inherit; color: inherit; cursor: pointer; border-radius: 6px; padding: 8px 12px; }
  select { border: 1px solid var(--rule); background: var(--board); max-width: 100%; }
  button { background: none; border: 0; font-weight: 600; }
  [aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  :disabled { cursor: wait; opacity: .65; }
  :focus-visible { outline: 3px solid var(--rattle); outline-offset: 2px; }
  .tabs { gap: 1px; }
  .controls { margin-top: 14px; border-block: 1px solid var(--rule); padding: 12px 0; }
  label { display: flex; align-items: center; gap: 8px; font-size: 14px; }
  #go { margin-left: auto; background: var(--action); color: white; min-width: 148px; padding: 11px 20px; }
  #go:hover:not(:disabled) { filter: brightness(1.15); }
  .status { padding: 12px 0; }
  #headline { font-weight: 650; }
  .note, small, footer { color: var(--dim); font-size: 13px; }
  footer a { color: inherit; }
  .arena { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(12px, 4vw, 44px); position: relative; }
  #rust { --accent: var(--rust); } #rattle { --accent: var(--rattle); }
  article { border-top: 5px solid var(--accent); min-width: 0; }
  .lane { padding: 9px 0; gap: 4px; color: var(--accent); }
  .clock { font: 650 clamp(18px, 3.4vw, 34px)/1.2 ui-monospace, Menlo, monospace; letter-spacing: -.045em; color: var(--ink); }
  .clock small { letter-spacing: normal; font: 500 13px/1.2 system-ui, sans-serif; }
  .grid { display: grid; grid-template: repeat(9, 1fr) / repeat(9, 1fr); aspect-ratio: 1; background: var(--board); border: 2px solid var(--ink); }
  .grid div { display: grid; place-items: center; font: 680 clamp(11px, 3vw, 25px)/1 system-ui, sans-serif; border-right: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
  .grid div:nth-child(3n) { border-right: 2px solid var(--ink); }
  .grid div:nth-child(n+19):nth-child(-n+27), .grid div:nth-child(n+46):nth-child(-n+54) { border-bottom: 2px solid var(--ink); }
  .grid div:nth-child(9n) { border-right: 0; } .grid div:nth-child(n+73) { border-bottom: 0; }
  .grid .filled { color: var(--accent); font-weight: 500; }
  .grid .clash { color: var(--bad); background: var(--alert); text-decoration: underline; }
  .verdict { font-weight: 650; color: var(--accent); }
  .bad { color: var(--bad); }
  .place { font-weight: 750; color: var(--accent); }
  .stats { font-variant-numeric: tabular-nums; color: var(--dim); font-size: 14px; }
  #countdown { position: absolute; inset: 0; place-items: center; display: none; background: color-mix(in srgb, var(--paper) 75%, transparent); font: 800 clamp(76px, 15vw, 160px)/1 system-ui, sans-serif; }
  .history { overflow-x: auto; margin: 20px 0 12px; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; }
  th, td { border-bottom: 1px solid var(--rule); padding: 9px 10px 9px 0; white-space: nowrap; }
  th { color: var(--dim); font-weight: 600; }
  td:nth-child(4), td:nth-child(5) { white-space: pre-line; }
  td:last-child { white-space: normal; }
  @media (max-width: 680px) {
    main { width: calc(100% - 20px); margin-top: 10px; }
    header, .controls, .status { gap: 6px; }
    .tabs { width: 100%; justify-content: space-between; }
    button, select { padding: 7px; font-size: 13px; }
    #go { min-width: 100%; }
    .lane { display: block; }
    .clock { margin-top: 4px; }
    .stats, .verdict, .place { font-size: 12px; }
    table, tbody { display: block; }
    thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
    tbody tr { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; padding: 10px 0; border-top: 1px solid var(--rule); }
    td { border: 0; white-space: normal; padding: 0; font-size: 13px; }
    td:first-child { font-weight: 650; }
    td:nth-child(2) { grid-column: 1 / -1; }
    td:nth-child(3) { grid-area: 1 / 2; text-align: right; color: var(--dim); }
    td:nth-child(3)::before { content: 'Attempts: '; }
    td:nth-child(4)::before { content: 'Rust '; color: var(--rust); }
    td:nth-child(5)::before { content: 'Rattle '; color: var(--rattle); }
    td:last-child { grid-column: 1 / -1; color: var(--dim); }
  }
</style>
</head>
<body>
<main>
  <header>
    <h1>Sudoku race</h1>
    <div class="tabs" role="group" aria-label="Mode">
      <button data-mode="race" aria-pressed="true">Race</button>
      <button data-mode="bench" aria-pressed="false">Benchmark</button>
      <button data-mode="marathon" aria-pressed="false">Marathon</button>
      <button data-mode="bug" aria-pressed="false">Bug hunt</button>
    </div>
  </header>
  <section class="controls" aria-label="Race settings">
    <label id="puzzle-wrap">Puzzle <select id="puzzle"></select></label>
    <label id="repeat-wrap">Attempts per puzzle <select id="repeat">
      <option>1</option><option>10</option><option selected>100</option><option>1000</option>
    </select></label>
    <div id="checks">
      <label><input type="checkbox" id="rust-check" checked> Rust checker</label>
      <label><input type="checkbox" id="rattle-check" checked> Rattle checker</label>
    </div>
    <button id="go">Start race</button>
  </section>
  <div class="status"><p id="headline" role="status"></p><p class="note" id="mode-note"></p></div>
  <section class="arena" aria-label="Sudoku boards">
    <article id="rust">
      <div class="lane"><h2>Rust</h2><div class="clock"></div></div>
      <div class="grid" role="list" aria-label="Rust grid"></div>
      <div class="status"><span class="verdict"></span><span class="place"></span></div>
      <p class="stats"></p>
    </article>
    <article id="rattle">
      <div class="lane"><h2>Rattle</h2><div class="clock"></div></div>
      <div class="grid" role="list" aria-label="Rattle grid"></div>
      <div class="status"><span class="verdict"></span><span class="place"></span></div>
      <p class="stats"></p>
    </article>
    <div id="countdown" role="status"></div>
  </section>
  <div class="history">
    <table>
      <thead><tr><th>Run</th><th>Puzzle</th><th>Attempts</th><th>Rust</th><th>Rattle</th><th>Result</th></tr></thead>
      <tbody id="history"></tbody>
    </table>
  </div>
  <footer>Round trip includes the network and the entire batch. Server time averages the search and any final check over all attempts. Both solvers use the same algorithm. Rattle also proves at build time that every checked grid it returns solves the puzzle.</footer>
</main>
<script>
  const PUZZLES = [
    ['Easy', '530070000600195000098000060800060003400803001700020006060000280000419005000080079'],
    ['Medium', '000000907000420180000705026100904000050000040000507009920108000034059000507000000'],
    ['Hard (Arto Inkala)', '800000000003600000070090200050007000000045700000100030001000068008500010090000400'],
    ['AI Escargot', '100007090030020008009600500005300900010080002600004000300000010040000007007000300'],
    ['17 clues', '000000010400000000020000000000050407008000300001090000300400200050100000000806000'],
    ['Against brute force', '000000000000003085001020000000507000004000100090000000500000073002010000000040009'],
    ['Broken (two 5s in a row)', '550070000600195000098000060800060003400803001700020006060000280000419005000080079'],
  ];
  const broken = PUZZLES.at(-1)[1];
  const modes = {
    race: ['Race', 'Round trip (ms) · If both answers are valid, the first reply wins.'],
    bench: ['Benchmark', 'Server average (µs/attempt) · Lower is faster. Both batches run concurrently.'],
    marathon: ['Marathon', 'Six puzzles, then a rejection test. Round trip (ms) per lap.'],
    bug: ['Bug hunt', 'Both searches skip the 3×3 box rule. Turn a checker off to reveal the conflicts.'],
  };
  const $ = (s, el = document) => el.querySelector(s);
  const select = $('#puzzle'), headline = $('#headline'), go = $('#go');
  const sides = { rust: $('#rust'), rattle: $('#rattle') };
  const ports = { rust: 8081, rattle: 8080 };
  const hosted = location.protocol === 'https:' || !Object.values(ports).includes(Number(location.port));
  const endpoint = engine => hosted ? `${location.origin}/api/${engine}` : `http://${location.hostname}:${ports[engine]}`;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let mode = 'race';
  let rustFirst = true;
  PUZZLES.forEach(([name], i) => select.add(new Option(name, i)));
  select.value = 2;
  for (const side of Object.values(sides)) {
    const grid = $('.grid', side);
    for (let i = 0; i < 81; i++) {
      const cell = document.createElement('div');
      cell.setAttribute('role', 'listitem');
      grid.appendChild(cell);
    }
  }

  function drawCell(cell, i, digit, kind) {
    cell.textContent = digit === '0' ? '' : digit;
    cell.className = kind;
    const label = kind === 'clash' ? 'conflict' : kind === 'filled' ? 'answer' : 'clue';
    cell.setAttribute('aria-label', `Row ${1 + Math.floor(i / 9)}, column ${i % 9 + 1}: ${digit === '0' ? 'blank' : label + ' ' + digit}`);
  }

  function roundTrip(ms) {
    return `${(Math.round(ms * 10) / 10).toFixed(1)} ms`;
  }

  function clock(side, time) {
    const i = time.indexOf(' ');
    const value = i < 0 ? time : time.slice(0, i);
    const unit = i < 0 ? '' : time.slice(i);
    const suffix = document.createElement('small');
    suffix.textContent = unit;
    $('.clock', side).replaceChildren(value, suffix);
  }

  function preview(index) {
    const [name, digits] = PUZZLES[index];
    const conflicts = clashes(digits);
    $('#mode-note').textContent = digits === broken
      ? 'Rejection test: both solvers should reject the two 5s in row 1.' + (mode === 'bug' ? ' Choose Hard to test boxes.' : '')
      : modes[mode][1];
    headline.textContent = `${name} · ${digits.replaceAll('0', '').length} clues`;
    for (const [engine, side] of Object.entries(sides)) {
      [...$('.grid', side).children].forEach((cell, i) => {
        drawCell(cell, i, digits[i], conflicts.has(i) ? 'clash' : '');
      });
      if (mode === 'bench') $('.clock', side).textContent = '—';
      else clock(side, roundTrip(0));
      $('.place', side).className = 'place';
      $('.place', side).textContent = '';
      $('.verdict', side).className = 'verdict';
      $('.verdict', side).textContent = 'Ready';
      $('.stats', side).textContent = $(`#${engine}-check`).checked ? 'Checker on' : 'Checker off';
    }
  }

  function choose(next) {
    mode = next;
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    $('#puzzle-wrap').style.display = mode === 'marathon' ? 'none' : '';
    $('#repeat-wrap').style.display = ['bench', 'marathon'].includes(mode) ? '' : 'none';
    $('#checks').style.display = mode === 'bug' ? '' : 'none';
    $('#rust-check').checked = mode !== 'bug';
    $('#rattle-check').checked = true;
    go.textContent = `Start ${modes[mode][0].toLowerCase()}`;
    preview(mode === 'marathon' ? 0 : select.value);
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => choose(b.dataset.mode)));
  for (const id of ['#puzzle', '#repeat', '#rust-check', '#rattle-check']) {
    $(id).addEventListener('change', () => preview(mode === 'marathon' ? 0 : select.value));
  }

  // Check both answers independently before awarding a place. Never rank a bad or missing grid.
  function clashes(grid, puzzle, ignoreBoxes = false) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) {
      if (!puzzle && grid[i] === '0') continue; // Blanks are allowed only in the clue preview.
      if (grid[i] === '0' || (puzzle && puzzle[i] !== '0' && puzzle[i] !== grid[i])) bad.add(i);
      for (let j = 0; j < i; j++) {
        if (grid[i] !== grid[j]) continue;
        if (Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 ||
            (!ignoreBoxes && Math.floor(i / 27) === Math.floor(j / 27) && Math.floor(i % 9 / 3) === Math.floor(j % 9 / 3))) {
          bad.add(i); bad.add(j);
        }
      }
    }
    return bad;
  }

  async function request(engine, digits, n, start) {
    const bug = mode === 'bug';
    const check = !bug || $(`#${engine}-check`).checked;
    const base = endpoint(engine);
    const query = `p=${digits}&n=${n}&b=${Number(bug)}&c=${Number(check)}`;
    const side = sides[engine];
    let elapsed;
    function tick() {
      if (elapsed !== undefined) return;
      const elapsedText = roundTrip(performance.now() - start);
      clock(side, mode === 'bench' ? `${elapsedText} batch` : elapsedText);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    try {
      const response = await fetch(`${base}/solve?${query}`, { signal: AbortSignal.timeout(120000) });
      const body = await response.text();
      elapsed = performance.now() - start;
      return { engine, check, ms: elapsed, body: response.ok ? body : null };
    } catch {
      elapsed = performance.now() - start;
      return { engine, check, ms: elapsed, body: null };
    }
  }

  // Decode, check and draw only after both response bodies have a timestamp.
  function decode({ engine, check, ms, body }, n) {
    let answer;
    try { answer = JSON.parse(body); } catch { answer = null; }
    if (answer?.engine !== engine || answer.n !== n || answer.checked !== check ||
        !Number.isSafeInteger(answer.micros) || answer.micros < 0 ||
        !((answer.status === 'none' && answer.grid === undefined) || (answer.status === 'solved' && typeof answer.grid === 'string' && /^[0-9]{81}$/.test(answer.grid)))) {
      return { engine, status: 'error', ms };
    }
    return { ...answer, ms };
  }

  function serverTime(answer) {
    const average = answer.micros / answer.n;
    return `${average < 1 ? '<1' : average.toFixed(answer.n === 1 ? 0 : 1)} µs/attempt`;
  }

  function primaryTime(answer) {
    return mode === 'bench' ? serverTime(answer) : roundTrip(answer.ms);
  }

  function display(answer, digits) {
    const side = sides[answer.engine];
    const verdict = $('.verdict', side);
    if (answer.status === 'error') {
      $('.clock', side).textContent = '—';
      verdict.textContent = hosted ? 'Server busy · try again shortly' : `Check server on port ${ports[answer.engine]}`;
      verdict.className = 'verdict bad';
      $('.stats', side).textContent = 'No usable response';
      return;
    }
    clock(side, primaryTime(answer));
    const server = `Server: ${serverTime(answer)}`;
    const trip = `Round trip: ${roundTrip(answer.ms)}`;
    const timings = mode === 'bench' ? [server, trip] : [trip, server];
    $('.stats', side).textContent = `${timings.join(' · ')} · Checker ${answer.checked ? 'on' : 'off'}`;
    if (answer.status === 'none') {
      verdict.textContent = digits === broken ? 'Passed · duplicate 5s rejected' : 'No grid returned';
      return;
    }
    const bad = clashes(answer.grid, digits);
    [...$('.grid', side).children].forEach((cell, i) => {
      drawCell(cell, i, answer.grid[i], bad.has(i) ? 'clash' : digits[i] === '0' ? 'filled' : '');
    });
    if (bad.size && mode === 'bug' && !answer.checked && !clashes(answer.grid, digits, true).size) {
      answer.status = 'box';
      verdict.textContent = `${bad.size} cells with box conflicts`;
    } else if (bad.size) {
      answer.status = 'wrong';
      verdict.textContent = `Wrong · ${bad.size} conflicting cells`;
      verdict.className = 'verdict bad';
    } else {
      verdict.textContent = 'Solved · valid grid';
    }
  }

  function compare(digits, rust, rattle) {
    const results = [rust, rattle];
    if (results.some(r => r.status === 'error')) return 'Server error · no winner';
    if (results.some(r => r.status === 'wrong')) return 'Invalid answer · no winner';
    if (digits === broken && results.every(r => r.status === 'none')) return 'Passed · both rejected the duplicate 5s';
    if (mode === 'bug') {
      if (results.every(r => r.checked && r.status === 'none')) return 'Both checkers on · no grids returned';
      if (results.every(r => r.status === 'box')) return 'Bug found · both grids break the box rule';
      if (results.some(r => r.status === 'box') && results.some(r => r.checked && r.status === 'none')) {
        return 'Bug found · the unchecked grid breaks the box rule';
      }
      return results.every(r => r.status === 'solved') ? 'Both grids are valid' : 'Unexpected Bug hunt result';
    }
    if (results.some(r => r.status === 'none')) return 'No valid pair · no winner';
    if (mode === 'bench' && serverTime(rust) === serverTime(rattle)) return 'Tie at displayed precision';
    const score = r => mode === 'bench' ? r.micros : Math.round(r.ms * 10);
    const delta = score(rust) - score(rattle);
    if (!delta) return 'Tie at timer precision';
    const winner = delta < 0 ? 'Rust' : 'Rattle';
    if (mode === 'bench') return `${winner} · lower average this batch`;
    $('.place', sides[winner.toLowerCase()]).textContent = '1st';
    return `${winner} wins by ${(Math.abs(delta) / 10).toFixed(1)} ms`;
  }

  async function lap(index, n) {
    const [name, digits] = PUZZLES[index];
    for (const side of Object.values(sides)) {
      $('.verdict', side).textContent = mode === 'bench' ? `Running ${n}× batch…` : 'Solving…';
    }
    // Dispatch both requests in the same turn, before awaiting either response.
    const order = rustFirst ? ['rust', 'rattle'] : ['rattle', 'rust'];
    rustFirst = !rustFirst;
    const start = performance.now();
    const replies = await Promise.all(order.map(engine => request(engine, digits, n, start)));
    if (order[0] === 'rattle') replies.reverse();
    const results = replies.map(reply => decode(reply, n));
    for (const answer of results) display(answer, digits);
    const result = compare(digits, ...results);
    headline.textContent = result;
    const row = document.createElement('tr');
    const times = results.map(r => {
      if (r.status === 'error') return 'Server error';
      if (r.status === 'wrong') return 'Invalid grid';
      const note = r.status === 'box' ? '\nBox conflicts' : r.status === 'none' && digits !== broken ? '\nNo grid' : '';
      return primaryTime(r) + note;
    });
    for (const text of [modes[mode][0], name, n, ...times, result]) {
      const td = document.createElement('td'); td.textContent = text; row.appendChild(td);
    }
    $('#history').prepend(row);
    return results;
  }

  go.addEventListener('click', async () => {
    const controls = document.querySelectorAll('.controls button, .controls input, .controls select, .tabs button');
    controls.forEach(control => control.disabled = true);
    const countdown = $('#countdown');
    const marathon = mode === 'marathon';
    const n = marathon || mode === 'bench' ? Number($('#repeat').value) : 1;
    const index = marathon ? 0 : Number(select.value);
    try {
      preview(index);
      countdown.style.display = 'grid';
      for (const count of [3, 2, 1]) {
        countdown.textContent = count;
        await wait(1000);
      }
      countdown.style.display = 'none';
      if (!marathon) {
        await lap(index, n);
        return;
      }
      let solved = 0, refused = 0;
      for (let i = 0; i < PUZZLES.length; i++) {
        if (i) { await wait(650); preview(i); }
        const pair = await lap(i, n);
        const rejectionTest = PUZZLES[i][1] === broken;
        if (!rejectionTest && pair.every(a => a.status === 'solved')) solved++;
        else if (rejectionTest && pair.every(a => a.status === 'none')) refused++;
        else { headline.textContent = `Marathon stopped on ${PUZZLES[i][0]}: ${headline.textContent}`; return; }
      }
      headline.textContent = `Marathon passed · ${solved} solved, ${refused} correctly rejected by both`;
    } finally {
      countdown.style.display = 'none';
      controls.forEach(control => control.disabled = false);
    }
  });
  choose('race');
</script>
</body>
</html>
"##;
