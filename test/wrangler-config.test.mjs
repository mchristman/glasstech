import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wranglerConfig = JSON.parse(
  readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf-8').replace(/\/\/.*$/gm, ''),
);
const sendEmailSource = readFileSync(path.join(rootDir, 'src/lib/sendEmail.ts'), 'utf-8');
const envExample = readFileSync(path.join(rootDir, '.env.example'), 'utf-8');

test('wrangler config enables nodejs_compat', () => {
  assert.ok(
    wranglerConfig.compatibility_flags?.includes('nodejs_compat'),
    'compatibility_flags must include "nodejs_compat", or Astro\'s SSR runtime throws ' +
      '"process is not defined" in the Workers runtime (astro dev and the deployed Worker).',
  );
});

test('email helper requires an explicit Resend sender', () => {
  assert.doesNotMatch(
    sendEmailSource,
    /onboarding@resend\.dev/,
    'sendEmail must not fall back to Resend\'s onboarding sender, which only delivers to sandbox recipients.',
  );
  assert.match(
    envExample,
    /Required sender address[\s\S]*FROM_EMAIL=/,
    'FROM_EMAIL should remain documented as required for production form delivery.',
  );
});
