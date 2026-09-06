import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wranglerConfig = JSON.parse(
  readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf-8').replace(/\/\/.*$/gm, ''),
);

test('wrangler config enables nodejs_compat', () => {
  assert.ok(
    wranglerConfig.compatibility_flags?.includes('nodejs_compat'),
    'compatibility_flags must include "nodejs_compat", or Astro\'s SSR runtime throws ' +
      '"process is not defined" in the Workers runtime (astro dev and the deployed Worker).',
  );
});

test('wrangler config deploys the production glasstech Worker', () => {
  assert.equal(
    wranglerConfig.name,
    'glasstech',
    'The Worker name controls the Cloudflare deployment target and must stay on the production glasstech Worker.',
  );
});

test('wrangler config serves the built Astro Worker with static assets', () => {
  assert.equal(wranglerConfig.main, '@astrojs/cloudflare/entrypoints/server');
  assert.deepEqual(wranglerConfig.assets, {
    directory: './dist',
    binding: 'ASSETS',
  });
});
