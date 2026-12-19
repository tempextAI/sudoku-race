// Read-only comparison: never generate either solver from the other one.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const extensions = { rust: '.rs', rattle: '.rt' };

async function paths(language) {
  const files = [];
  for (const crate of ['server', 'solver']) {
    const dir = `${language}/${crate}/src/`;
    for (const path of await readdir(new URL(dir, root), { recursive: true })) {
      const ext = extensions[language];
      assert.ok(path.endsWith(ext), `unexpected file: ${dir}${path}`);
      files.push(`${crate}/src/${path.slice(0, -ext.length)}`);
    }
  }
  return files.sort();
}

function executableSource(text) {
  // Remove only the known Rattle declarations. Don't normalize expressions or control flow.
  return text.replace(/^#!\[(?:targets\("x86_64-linux"\)|dialect\(Rust\))\]\n/gm, '')
    .replace(/^#\[(?:total|unconfined)\]\n/gm, '')
    .replace(/^ghost \{ from native\.List use get_or \};\n/gm, '')
    .replace(/^    (?:requires|ensures)(?: \w+)? \{ [^{}\n]+ \}\n/gm, '')
    .replace(/\n\{\n/g, ' {\n')
    .replace(/\n+/g, '\n');
}

test('both source trees have identical paths and executable code', async () => {
  const files = await paths('rust');
  assert.deepEqual(files, await paths('rattle'));
  assert.deepEqual(files, ['server/src/http', 'server/src/main', 'server/src/page', 'solver/src/lib', 'solver/src/search']);
  for (const file of files) {
    const rust = await readFile(new URL(`rust/${file}.rs`, root), 'utf8');
    let rattle = await readFile(new URL(`rattle/${file}.rt`, root), 'utf8');
    if (file === 'server/src/page') {
      assert.equal(rattle, rust);
      continue;
    }
    if (file === 'server/src/main') {
      rattle = rattle.replace('TcpListener::bind("127.0.0.1:8080")', 'TcpListener::bind("127.0.0.1:8081")');
    }
    if (file === 'server/src/http') {
      rattle = rattle.replaceAll(String.raw`\"engine\":\"rattle\"`, String.raw`\"engine\":\"rust\"`);
    }
    assert.equal(executableSource(rattle), rust.replace(/\n+/g, '\n'), file);
  }
});
