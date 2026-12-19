import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const input = path => new URL(path, root);
const preview = {
  DEMO_URL: 'https://sudoku.invalid', SOURCE_URL: 'https://source.invalid/tree/main/rattle/examples/sudoku',
  RUST_ID: 'preview-rust', RATTLE_ID: 'preview-rattle',
};

export async function build(out, settings = preview, main = 'worker.mjs') {
  const { DEMO_URL: site, SOURCE_URL: source, RUST_ID, RATTLE_ID } = settings;
  assert.match(site, /^https:\/\/[a-z0-9.-]+$/);
  const host = new URL(site).hostname;
  assert.equal(site, `https://${host}`);
  assert.ok(host.length <= 253 && /^[a-z]{2,63}$/.test(host.split('.').at(-1)) && host.includes('.'));
  assert.ok(host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)));
  assert.doesNotMatch(host, /(?:^|\.)workers\.dev$/);
  assert.match(source, /^https:\/\/[a-z0-9.-]+\/[\w./-]+\/rattle\/examples\/sudoku$/i);
  if (settings !== preview) {
    for (const id of [RUST_ID, RATTLE_ID]) assert.match(id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    assert.notEqual(RUST_ID.toLowerCase(), RATTLE_ID.toLowerCase());
    for (const url of [site, source]) assert.ok(!new URL(url).hostname.endsWith('.invalid'));
  }
  const page = await readFile(input('ui/page.rs'), 'utf8');
  const html = page.match(/r##"(<!doctype html>[\s\S]+)"##;/)[1];
  const puzzles = [...html.matchAll(/\['[^']+', '(\d{81})'\]/g)].map(m => m[1]);
  assert.equal(new Set(puzzles).size, 7);
  const description = 'Race Rust and Rattle on the same Sudoku. Compare server times, then try a deliberate bug and see what the checkers catch.';
  const meta = `<link rel="canonical" href="${site}/">
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:title" content="Sudoku race · Rust vs Rattle">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${site}/">
<meta property="og:image" content="${site}/race.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Rust and Rattle start with identical Sudoku clues.">
<meta name="twitter:card" content="summary_large_image">`;
  const fileBase = new URL(source).hostname === 'github.com' ? source.replace('/tree/', '/blob/') : source;
  const links = `<p><a href="${source}">Compare source</a> · <a href="${fileBase}/MEASUREMENTS.md">Method</a> · <a href="/samples.csv">Raw CSV</a></p>`;
  const index = html.replace('</head>', `${meta}\n</head>`).replace('</footer>', `${links}</footer>`)
    .replace('<option>1000</option>', '');
  const hash = createHash('sha256').update(index.split('<script>')[1].split('</script>')[0]).digest('base64');
  const headers = `/*
  Content-Security-Policy: default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`;
  const config = {
    name: 'sudoku-race', main, compatibility_date: '2026-06-01',
    workers_dev: false, preview_urls: false,
    routes: [{ pattern: host, custom_domain: true }],
    assets: { directory: './assets', not_found_handling: 'none' },
    vars: { PUZZLES: puzzles },
    vpc_services: [{ binding: 'RUST', service_id: RUST_ID }, { binding: 'RATTLE', service_id: RATTLE_ID }],
    ratelimits: [{ name: 'LIMIT', namespace_id: '28361', simple: { limit: 36, period: 60 } }],
  };
  const assets = resolve(out, 'assets');
  await mkdir(assets, { recursive: true });
  const files = ['_headers', 'index.html', 'race.png', 'samples.csv'];
  assert.ok((await readdir(assets)).every(name => files.includes(name)), 'Unexpected public asset');
  await writeFile(resolve(assets, 'index.html'), index);
  await writeFile(resolve(assets, '_headers'), headers);
  await copyFile(input('cloudflare/race.png'), resolve(assets, 'race.png'));
  await copyFile(input('samples.csv'), resolve(assets, 'samples.csv'));
  await copyFile(input('cloudflare/worker.mjs'), resolve(out, 'worker.mjs'));
  await writeFile(resolve(out, 'wrangler.json'), JSON.stringify(config, null, 2) + '\n');
  return config;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.ok(['--preview', '--release'].includes(process.argv[2]), 'Choose --preview or --release');
  await build(fileURLToPath(input('dist/')), process.argv[2] === '--release' ? process.env : preview);
}
