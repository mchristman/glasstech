import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'deploy-cloudflare.yml'), 'utf-8');

function indexOfRequiredText(text) {
  const index = workflow.indexOf(text);
  assert.notEqual(index, -1, `Expected deploy workflow to include: ${text}`);
  return index;
}

test('Cloudflare deploy workflow only runs from production release triggers', () => {
  assert.match(
    workflow,
    /on:\n\s+push:\n\s+branches:\n\s+- main\n\s+workflow_dispatch:/,
  );
});

test('Cloudflare deploy workflow keeps minimal required permissions', () => {
  assert.match(
    workflow,
    /permissions:\n\s+contents: read\n\s+deployments: write/,
  );
});

test('Cloudflare deploy workflow builds and tests before deploying', () => {
  const install = indexOfRequiredText('run: npm ci');
  const build = indexOfRequiredText('run: npm run build');
  const testStep = indexOfRequiredText('run: node --test test/*.test.mjs');
  const deploy = indexOfRequiredText('uses: cloudflare/wrangler-action@v4');

  assert.ok(install < build, 'Dependencies must be installed before building.');
  assert.ok(build < testStep, 'The deploy workflow must build before running tests.');
  assert.ok(testStep < deploy, 'The deploy workflow must run tests before deploying.');
  assert.match(workflow, /command: deploy/);
});

test('Cloudflare deploy workflow uses the configured API token secret', () => {
  assert.match(workflow, /apiToken: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/);
});
