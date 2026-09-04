import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function parseJsonc(fileUrl) {
  const contents = readFileSync(fileUrl, 'utf8');
  return JSON.parse(contents.replaceAll(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''));
}

const wranglerConfig = parseJsonc(new URL('../wrangler.jsonc', import.meta.url));
const deployWorkflow = readFileSync(new URL('../.github/workflows/deploy-cloudflare.yml', import.meta.url), 'utf8');

function assertWorkflowContains(snippet) {
  assert.ok(deployWorkflow.includes(snippet), `Expected deploy workflow to contain:\n${snippet}`);
}

function stepIndex(name) {
  const index = deployWorkflow.indexOf(`- name: ${name}`);
  assert.notEqual(index, -1, `Expected deploy workflow to include "${name}" step`);
  return index;
}

test('wrangler config targets the production Glasstech Worker build output', () => {
  assert.equal(wranglerConfig.name, 'glasstech');
  assert.equal(wranglerConfig.main, '@astrojs/cloudflare/entrypoints/server');
  assert.equal(wranglerConfig.assets.directory, './dist');
  assert.equal(wranglerConfig.assets.binding, 'ASSETS');
  assert.ok(wranglerConfig.compatibility_flags.includes('global_fetch_strictly_public'));
  assert.ok(wranglerConfig.compatibility_flags.includes('nodejs_compat'));
});

test('Cloudflare deploy workflow validates the app before deployment', () => {
  assertWorkflowContains('on:\n  push:\n    branches:\n      - main\n  workflow_dispatch:');
  assertWorkflowContains('permissions:\n      contents: read\n      deployments: write');

  const orderedSteps = [
    'Checkout',
    'Setup Node.js',
    'Install dependencies',
    'Build',
    'Test',
    'Deploy to Cloudflare Workers',
  ].map(stepIndex);

  assert.deepEqual(orderedSteps, [...orderedSteps].sort((a, b) => a - b));
  assertWorkflowContains('run: node --test test/*.test.mjs');
});

test('Cloudflare deploy workflow uses the configured Wrangler deploy action and token secret', () => {
  assertWorkflowContains('uses: cloudflare/wrangler-action@v4');
  assertWorkflowContains('apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}');
  assertWorkflowContains('command: deploy');
  assertWorkflowContains('env:\n          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}');
});
