// Checks the Worker's configuration (cloudflare.config.ts): the contact form's addresses match the site's, and it imports none of the
// site's files. The dev server refuses to serve any file the configuration loads, so sharing one breaks `npm run dev` (not the build).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import config from '../cloudflare.config.ts';
import { CONTACT_ADDRESS, CONTACT_SENDER } from '../src/lib/site.ts';

for (const mode of ['production', 'test']) {
  const { worker } = config({ mode, isPreview: false });
  assert.deepEqual(
    worker?.env?.CONTACT_EMAIL,
    { type: 'send-email', destinationAddress: CONTACT_ADDRESS, allowedSenderAddresses: [CONTACT_SENDER] },
    `${mode}: the addresses in cloudflare.config.ts and src/lib/site.ts must match`,
  );
}

// The Google project and service account behind the volunteer spreadsheet have to be real ones before a deploy.
const deployed = JSON.stringify(config({ mode: 'production', isPreview: false }).worker?.env);
assert.match(deployed, /"workloadIdentityProvider"/);
assert.ok(
  !deployed.match(/projects\/0+\/|not-set-yet/),
  'fill in GOOGLE_PROJECT_NUMBER and GOOGLE_SERVICE_ACCOUNT in cloudflare.config.ts (README, Volunteer spreadsheet)',
);

const source = readFileSync(new URL('../cloudflare.config.ts', import.meta.url), 'utf8');
const local = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([./][^'"]*)['"]/g)].map((match) => match[1]);
assert.deepEqual(local, [], 'cloudflare.config.ts must not import local files: the dev server would refuse to serve them');

process.stdout.write('test-config: ok\n');
