import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'deploy-cloudflare.yml'), 'utf-8');

function getIndentedBlock(anchor) {
  const lines = workflow.split('\n');
  const startIndex = lines.findIndex((line) => line.trim() === anchor);
  assert.notEqual(startIndex, -1, `Expected to find "${anchor}" block.`);

  const anchorIndent = lines[startIndex].match(/^\s*/)[0].length;
  const block = [];

  for (const line of lines.slice(startIndex + 1)) {
    if (!line.trim()) continue;

    const indent = line.match(/^\s*/)[0].length;
    if (indent <= anchorIndent) break;
    block.push(line.trim());
  }

  return block;
}

function assertStepOrder(stepNames) {
  const indexes = stepNames.map((stepName) => {
    const index = workflow.indexOf(`- name: ${stepName}`);
    assert.notEqual(index, -1, `Expected to find "${stepName}" step.`);
    return index;
  });

  for (let index = 1; index < indexes.length; index += 1) {
    assert.ok(indexes[index - 1] < indexes[index], `${stepNames[index - 1]} should run before ${stepNames[index]}.`);
  }
}

test('Cloudflare deploy workflow only runs from main pushes and manual dispatch', () => {
  assert.match(workflow, /^on:\n\s{2}push:\n\s{4}branches:\n\s{6}- main\n\s{2}workflow_dispatch:\s*$/m);
  assert.doesNotMatch(workflow, /^\s{2}pull_request:/m);
  assert.doesNotMatch(workflow, /^\s{2}pull_request_target:/m);
});

test('Cloudflare deploy job keeps repository permissions narrowly scoped', () => {
  const permissions = getIndentedBlock('permissions:');

  assert.deepEqual(permissions, ['contents: read', 'deployments: write']);
});

test('Cloudflare deploy validates the built site before deploying', () => {
  assertStepOrder(['Checkout', 'Setup Node.js', 'Install dependencies', 'Build', 'Test', 'Deploy to Cloudflare Workers']);

  assert.match(workflow, /^\s{8}uses: actions\/checkout@v7$/m);
  assert.match(workflow, /^\s{8}uses: actions\/setup-node@v6$/m);
  assert.match(workflow, /^\s{10}node-version: "22"$/m);
  assert.match(workflow, /^\s{10}cache: npm$/m);
  assert.match(workflow, /^\s{8}run: npm ci$/m);
  assert.match(workflow, /^\s{8}run: npm run build$/m);
  assert.match(workflow, /^\s{8}timeout-minutes: 3\n\s{8}run: node --test test\/\*.test\.mjs$/m);
});

test('Cloudflare deploy uses Wrangler with the configured API token secret', () => {
  assert.match(workflow, /^\s{8}uses: cloudflare\/wrangler-action@v4$/m);
  assert.match(workflow, /^\s{10}apiToken: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}$/m);
  assert.match(workflow, /^\s{10}command: deploy$/m);
  assert.match(workflow, /^\s{10}CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}$/m);
});
