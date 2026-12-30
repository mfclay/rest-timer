// Runs a copy of the hosted version for lakebed-tests/, with a pretend owner. A copy, so that a
// real .env.lakebed.server in lakebed/ is never used or replaced. Its data is gone when it stops.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [port, ownerId] = process.argv.slice(2);
const root = fileURLToPath(new URL('../', import.meta.url));
const copy = mkdtempSync(join(tmpdir(), 'rest-timer-lakebed-'));
for (const part of ['server', 'client', 'shared', 'favicon.svg']) cpSync(join(root, 'lakebed', part), join(copy, part), { recursive: true });
writeFileSync(join(copy, '.env.lakebed.server'), `OWNER_ID=${ownerId}\n`);

const server = spawn(process.execPath, [join(root, 'node_modules/lakebed/bin/lakebed.js'), 'dev', copy, '--port', port], { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => {
  rmSync(copy, { recursive: true, force: true });
  process.exit(code ?? 0);
});
