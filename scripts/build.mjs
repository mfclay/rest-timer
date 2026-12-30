// Joins the files in src/ into index.html, the one file the browser runs.
//
//   npm run build   write index.html
//   npm run check   fail if index.html doesn't match src/, and say why
//
// index.html carries a hash of everything it was built from, so a mismatch can be
// explained: a different hash means src/ changed without a rebuild; the same hash with
// different contents means index.html was edited directly.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');

const PAGE = 'src/page.html';
const STYLES = 'src/styles.css';
// All of these share one scope, and run in this order. storage comes before state because
// state loads the saved settings and history as soon as it runs.
const SCRIPTS = [
  'defaults', 'storage', 'state', 'time', 'device', 'render', 'session', 'live-session',
  'config', 'modals', 'core', 'progress', 'history', 'fill-core', 'end-session', 'export-import', 'sync', 'keyboard', 'start',
].map((name) => `src/js/${name}.js`);

function build() {
  const { version } = JSON.parse(read('package.json'));
  const files = [PAGE, STYLES, ...SCRIPTS].map((path) => [path, read(path)]);
  const sourceHash = createHash('sha256').update(JSON.stringify([version, files])).digest('hex');

  const text = Object.fromEntries(files);
  const parts = {
    banner: [
      '<!--',
      '  Generated file: do not edit. Change the files in src/, then run: npm run build',
      `  Version: ${version}`,
      `  Source hash: ${sourceHash}`,
      '-->',
    ].join('\n'),
    styles: text[STYLES].trimEnd(),
    script: SCRIPTS.map((path) => text[path]).join('\n').trimEnd(),
    version,
    build: sourceHash.slice(0, 7),
  };
  const fill = (template) => template.replace(/\{\{(\w+)\}\}/g, (match, name) => {
    if (!(name in parts)) throw new Error(`Unknown placeholder ${match}`);
    return parts[name];
  });
  // Two passes: the first puts the script in the page, the second fills in its version.
  return { html: fill(fill(text[PAGE])), sourceHash };
}

const output = fileURLToPath(new URL('index.html', root));
const { html, sourceHash } = build();

if (process.argv.includes('--check')) {
  const current = read('index.html');
  if (current === html) {
    console.log(`index.html matches src/ (source hash ${sourceHash})`);
  } else {
    const stamped = current.match(/Source hash: ([0-9a-f]{64})/)?.[1] ?? 'none';
    console.error('index.html does not match src/.');
    console.error(`  hash in index.html: ${stamped}`);
    console.error(`  hash of src/:       ${sourceHash}`);
    console.error(stamped === sourceHash
      ? 'The hashes match, so index.html was edited directly. Move that change into src/, then run: npm run build'
      : 'src/ changed after the last build. Run: npm run build');
    process.exit(1);
  }
} else {
  writeFileSync(output, html);
  console.log(`Built index.html (source hash ${sourceHash})`);
}
