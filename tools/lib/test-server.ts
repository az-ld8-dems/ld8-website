// Runs the site's test build (.cloudflare/output/, from `npm run build:test`: the production build, plus the five addresses below) with
// `astro preview` on the local Workers runtime, with a database of its own (LD8_TEST_STATE, a temporary folder) filled with the site's
// seed and made-up content (sample-content.ts), for the smoke test and Lighthouse. Nothing touches .cloudflare/state/ or Cloudflare.
//
// Events come from a made-up calendar feed (sample-calendar.ts), and addresses from a made-up geocoder (sample-geocoder.ts), both served
// on a local port, with a made-up Mailchimp, Google Sheets and Turnstile (sample-mailchimp.ts, sample-google.ts, sample-turnstile.ts):
// CALENDAR_FEED_URL, GEOCODER_URL, MAILCHIMP_URL, GOOGLE_URL and TURNSTILE_URL point the site at them.
//
// EmDash creates its tables on the first request, so the server is started once to make the database, stopped, seeded with the
// `emdash seed` CLI (which writes the SQLite file the local D1 keeps), and started again.

import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { sampleCalendar } from './sample-calendar.ts';
import { sampleContent, samplePhotos } from './sample-content.ts';
import { sampleGeocoder } from './sample-geocoder.ts';
import { GOOGLE, sampleGoogle } from './sample-google.ts';
import { MAILCHIMP, sampleMailchimp } from './sample-mailchimp.ts';
import { TURNSTILE, turnstileAnswer } from './sample-turnstile.ts';

const root = new URL('../../', import.meta.url).pathname;
const bin = (name: string) => join(root, 'node_modules', '.bin', name);
const output = join(root, '.cloudflare', 'output', 'v1', 'config.json');

export interface TestServer {
  base: string;
  close(): Promise<void>;
}

export async function startTestServer(): Promise<TestServer> {
  // A production build doesn't declare the five addresses (cloudflare.config.ts), so the site would call the real services.
  const mode = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')).buildContext?.mode : undefined;
  if (mode !== 'test') throw new Error(`no test build in .cloudflare/output/ (found ${mode ?? 'none'}): run \`npm run build:test\` first`);
  const state = await mkdtemp(join(tmpdir(), 'ld8-test-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const feed = await serveFixtures();
  const vars = {
    CALENDAR_FEED_URL: `${feed.url}/calendar.ics`,
    GEOCODER_URL: `${feed.url}/geocoder`,
    MAILCHIMP_URL: `${feed.url}/mailchimp`,
    MAILCHIMP_API_KEY: MAILCHIMP.apiKey,
    MAILCHIMP_AUDIENCE_ID: MAILCHIMP.audienceId,
    GOOGLE_URL: `${feed.url}/google`,
    VOLUNTEER_SHEET_ID: GOOGLE.sheetId,
    TURNSTILE_URL: `${feed.url}/turnstile`,
    TURNSTILE_SITE_KEY: TURNSTILE.siteKey,
    TURNSTILE_SECRET_KEY: TURNSTILE.secretKey,
  };

  let worker = startWorker(state, port, vars);
  try {
    await waitFor(`${base}/`, worker);
    await stop(worker);
    await seed(state);
    worker = startWorker(state, port, vars);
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
  // The last few KB of the server's output, for the error when it never answers.
  log(): string;
}

// The site's secrets come from the environment here (cloudflare.config.ts declares the five addresses in test mode). A `.dev.vars` file
// in the project would replace the environment entirely, so the server refuses to start with one.
function startWorker(state: string, port: number, vars: Record<string, string>): Worker {
  if (existsSync(join(root, '.dev.vars'))) throw new Error('.dev.vars would hide the test addresses from the site: move it aside');
  // `--ignore-lock`: a one-off server in the foreground. Without it, Astro runs preview as a background service when it detects an
  // AI agent, which the test could not stop. In a process group of its own, so stopping it stops the workerd it starts too.
  const child = spawn(bin('astro'), ['preview', '--host', '127.0.0.1', '--port', String(port), '--ignore-lock'], {
    cwd: root,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...vars, LD8_TEST_STATE: state, CF_SEND_TELEMETRY: 'false', WRANGLER_SEND_METRICS: 'false' },
  });
  let log = '';
  const keep = (chunk: Buffer) => {
    log = (log + chunk.toString()).slice(-4000);
  };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  return { child, log: () => log };
}

// Stops the server's whole process group (see startWorker), and waits until none of it is left.
async function stop({ child }: Worker): Promise<void> {
  const group = child.pid;
  if (group === undefined) return;
  // Signal 0 only checks whether any process is left.
  const signal = (name: NodeJS.Signals | 0): boolean => {
    try {
      process.kill(-group, name);
      return true;
    } catch {
      return false; // No process is left in the group.
    }
  };
  if (!signal('SIGTERM')) return;
  for (let waited = 0; waited < 10_000; waited += 200) {
    await new Promise((r) => setTimeout(r, 200));
    if (!signal(0)) return;
  }
  signal('SIGKILL');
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
  throw new Error(`the test server did not answer ${url} within 90 s (${last}). the server said:\n${worker.log()}`);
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
  // The photos go into the local copy of the media bucket (cloudflare.config.ts), under the test's own state folder.
  for (const file of samplePhotos) {
    const object = ['r2', 'object', 'put', `azld8dems-media/${file}`, '--file', join(root, 'content', 'photos', file)];
    await promisify(execFile)(bin('wrangler'), [...object, '--content-type', 'image/jpeg', '--local', '--persist-to', state], {
      cwd: state,
      env: { ...process.env, CF_SEND_TELEMETRY: 'false', WRANGLER_SEND_METRICS: 'false' },
    });
  }
}

// The feed is built when asked for, so its dates are relative to the moment the page is rendered.
async function serveFixtures(): Promise<{ url: string; close(): Promise<void> }> {
  const mailchimp = sampleMailchimp();
  const google = sampleGoogle();
  const server = createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/mailchimp/') || url.pathname.startsWith('/google/')) {
      let sent = '';
      for await (const chunk of req) sent += chunk;
      const { authorization } = req.headers;
      const { status, body } = url.pathname.startsWith('/google/')
        ? google.answer(url.pathname.slice('/google'.length) + url.search, sent)
        : mailchimp.answer(req.method ?? 'GET', url.pathname.slice('/mailchimp'.length), authorization, sent);
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
      return;
    }
    if (url.pathname === '/turnstile') {
      let sent = '';
      for await (const chunk of req) sent += chunk;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(turnstileAnswer(sent)));
      return;
    }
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
