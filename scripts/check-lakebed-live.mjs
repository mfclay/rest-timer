// After a deploy: is the live app the version in index.html? Waits up to a minute for it.
import { readFileSync } from 'node:fs';

const url = process.argv[2];
const build = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/Source hash: ([0-9a-f]{7})/)[1];
for (let tries = 0; tries < 12; tries += 1) {
  try {
    const page = await (await fetch(url, { cache: 'no-store' })).text();
    const script = page.match(/src="([^"]*client\.js[^"]*)"/)[1];
    if ((await (await fetch(new URL(script, url))).text()).includes(build)) {
      console.log(`${url} is running build ${build}`);
      process.exit(0);
    }
  } catch (e) { console.log(e.message); }
  await new Promise((resolve) => setTimeout(resolve, 5_000));
}
console.error(`${url} is not running build ${build}`);
process.exit(1);
