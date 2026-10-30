import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

// Run after npm run build. Exercise the actual Express + Astro production server,
// because Astro's development server does not reproduce this routing regression.
let server;
let baseUrl;
let output = '';

before(async () => {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', data => { output += data; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server startup timed out: ${output}`)), 15000);
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited (${code}): ${output}`)); });
    server.stdout.on('data', data => {
      output += data;
      if (output.includes('Server listening')) { clearTimeout(timer); resolve(); }
    });
  });
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
});

const locations = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname);

async function page(path) {
  let url = new URL(path, baseUrl);
  const visited = new Set();
  for (let hop = 0; hop <= 3; hop++) {
    assert(!visited.has(url.href), `Redirect loop for ${path}`);
    visited.add(url.href);
    const response = await fetch(url, { redirect: 'manual' });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      assert(location, `Redirect without Location for ${path}`);
      await response.body?.cancel();
      url = new URL(location, url);
      assert.equal(url.origin, baseUrl, `Unexpected external redirect for ${path}`);
      continue;
    }
    assert.equal(response.status, 200, `${path} returned ${response.status}`);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    return { body: await response.text(), redirects: hop };
  }
  assert.fail(`Too many redirects for ${path}`);
}

test('Events accepts both slash forms directly, including query parameters', async () => {
  for (const path of ['/events', '/events/', '/events?source=calendar', '/events/?source=calendar']) {
    const result = await page(path);
    assert.equal(result.redirects, 0, `${path} should render without a redirect`);
    assert.match(result.body, /Upcoming Events/);
    assert.match(result.body, /Church Barbecue/);
  }
});

test('Every main navigation and sitemap page loads with and without a trailing slash', async t => {
  const site = await readFile('src/data/site.ts', 'utf8');
  const nav = site.match(/export const NAV = \[([\s\S]*?)\];/);
  assert(nav, 'Main navigation not found');
  const paths = new Set([...nav[1].matchAll(/href:\s*'([^']+)'/g)].map(match => match[1]));
  const sitemapIndex = await readFile('dist/client/sitemap-index.xml', 'utf8');
  const maps = locations(sitemapIndex);
  assert(maps.length > 0, 'Sitemap index is empty');
  for (const map of maps) {
    for (const path of locations(await readFile(`dist/client${map}`, 'utf8'))) paths.add(path);
  }
  assert(paths.size >= 8, 'Expected all main navigation pages');
  for (const path of paths) {
    await t.test(path || '/', async () => {
      const clean = path.replace(/\/+$/, '') || '/';
      await page(clean);
      if (clean !== '/') await page(`${clean}/`);
    });
  }
});
