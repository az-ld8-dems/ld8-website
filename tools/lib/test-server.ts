// Runs the production build (dist/, from `npm run build`) on the local Workers runtime with a database of its own, filled with the
// site's seed and made-up content (sample-content.ts), for the smoke test and Lighthouse. Nothing touches .wrangler/ or Cloudflare.
//
// Events come from a made-up calendar feed (sample-calendar.ts), and addresses from a made-up geocoder (sample-geocoder.ts), both served
// on a local port: CALENDAR_FEED_URL and GEOCODER_URL point the site at them.
//
// EmDash creates its tables on the first request, so the server is started once to make the database, stopped, seeded with the
// `emdash seed` CLI (which writes the SQLite file the local D1 keeps), and started again.

import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { sampleCalendar } from './sample-calendar.ts';
import { sampleContent } from './sample-content.ts';
import { sampleGeocoder } from './sample-geocoder.ts';

const root = new URL('../../', import.meta.url).pathname;
const bin = (name: string) => join(root, 'node_modules', '.bin', name);
const config = join(root, 'dist', 'server', 'wrangler.json');

export interface TestServer {
  base: string;
  close(): Promise<void>;
}

export async function startTestServer(): Promise<TestServer> {
  if (!existsSync(config)) throw new Error('no build in dist/: run `npm run build` first');
  const state = await mkdtemp(join(tmpdir(), 'ld8-test-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const feed = await serveFixtures();
  const envFile = join(state, 'test.env');
  await writeFile(envFile, `CALENDAR_FEED_URL=${feed.url}/calendar.ics\nGEOCODER_URL=${feed.url}/geocoder\n`);

  let worker = startWorker(state, port, envFile);
  try {
    await waitFor(`${base}/`, worker);
    await stop(worker);
    await seed(state);
    worker = startWorker(state, port, envFile);
    await waitFor(`${base}/`, worker);
  } catch (error) {
    await stop(worker);
    await feed.close();
    await rm(state, { recursive: true, force: true });
    throw error;
  }
  return {
    base,
    async close() {
      await stop(worker);
      await feed.close();
      await rm(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

interface Worker {
  child: ChildProcess;
  // The last few KB of wrangler's output, for the error when the server never answers.
  log(): string;
}

function startWorker(state: string, port: number, envFile: string): Worker {
  const child = spawn(
    bin('wrangler'),
    [
      'dev',
      '--config',
      config,
      '--persist-to',
      state,
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--show-interactive-dev-session=false',
      '--env-file',
      envFile,
    ],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  );
  let log = '';
  const keep = (chunk: Buffer) => {
    log = (log + chunk.toString()).slice(-4000);
  };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  return { child, log: () => log };
}

async function stop({ child }: Worker): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
  await exited;
  clearTimeout(timer);
}

async function waitFor(url: string, worker: Worker): Promise<void> {
  const deadline = Date.now() + 90_000;
  let last = '';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      if (worker.child.exitCode !== null) break;
      last = `status ${res.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
      if (worker.child.exitCode !== null) break;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the test server did not answer ${url} within 90 s (${last}). wrangler said:\n${worker.log()}`);
}

// The local D1 database is one SQLite file under the state folder.
async function seed(state: string): Promise<void> {
  const dir = join(state, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite') : [];
  if (files.length !== 1 || !files[0]) throw new Error(`expected one D1 database in ${dir}, found ${files.length}`);
  const database = join(dir, files[0]);
  const siteSeed = JSON.parse(await readFile(join(root, '.emdash', 'seed.json'), 'utf8'));
  const seedFile = join(state, 'test-seed.json');
  await writeFile(seedFile, JSON.stringify({ ...siteSeed, content: sampleContent }));
  await promisify(execFile)(bin('emdash'), ['seed', seedFile, '--database', database, '--on-conflict', 'skip'], { cwd: root });
}

// The feed is built when asked for, so its dates are relative to the moment the page is rendered.
async function serveFixtures(): Promise<{ url: string; close(): Promise<void> }> {
  const server = createHttpServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/geocoder') {
      const { status, body } = sampleGeocoder(url);
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' });
    res.end(sampleCalendar(new Date()));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (typeof address !== 'object' || !address) throw new Error('the fixtures server has no port');
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no port'))));
    });
  });
}
