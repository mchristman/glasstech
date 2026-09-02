import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'yaml';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = parse(readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8'));
const claudeJob = workflow.jobs.claude;

test('Claude workflow only exposes explicit comment-driven triggers', () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), [
    'issue_comment',
    'issues',
    'pull_request_review',
    'pull_request_review_comment',
  ]);

  assert.deepEqual(workflow.on.issue_comment.types, ['created']);
  assert.deepEqual(workflow.on.pull_request_review_comment.types, ['created']);
  assert.deepEqual(workflow.on.pull_request_review.types, ['submitted']);
  assert.deepEqual(workflow.on.issues.types, ['opened', 'assigned']);
  assert.equal(workflow.on.pull_request, undefined);
  assert.equal(workflow.on.pull_request_target, undefined);
});

test('Claude job requires an explicit @claude request for each trigger surface', () => {
  const condition = claudeJob.if.replace(/\s+/g, ' ');

  for (const eventName of [
    'issue_comment',
    'pull_request_review_comment',
    'pull_request_review',
    'issues',
  ]) {
    assert.match(condition, new RegExp(`github\\.event_name == '${eventName}'`));
  }

  assert.match(condition, /contains\(github\.event\.comment\.body, '@claude'\)/);
  assert.match(condition, /contains\(github\.event\.review\.body, '@claude'\)/);
  assert.match(condition, /contains\(github\.event\.issue\.body, '@claude'\)/);
});

test('Claude job keeps repository permissions read-only except OIDC token minting', () => {
  assert.deepEqual(claudeJob.permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});

test('Claude action receives only the Anthropic secret after a shallow checkout', () => {
  const steps = claudeJob.steps;
  const checkoutIndex = steps.findIndex((step) => step.name === 'Checkout repository');
  const claudeIndex = steps.findIndex((step) => step.name === 'Run Claude Code');

  assert.ok(checkoutIndex >= 0, 'Claude workflow should check out repository contents first.');
  assert.ok(claudeIndex > checkoutIndex, 'Claude action should run after checkout.');
  assert.equal(steps[checkoutIndex].uses, 'actions/checkout@v4');
  assert.equal(steps[checkoutIndex].with['fetch-depth'], 1);

  assert.equal(steps[claudeIndex].uses, 'anthropics/claude-code-action@v1');
  assert.deepEqual(Object.keys(steps[claudeIndex].with), ['anthropic_api_key']);
  assert.equal(steps[claudeIndex].with.anthropic_api_key, '${{ secrets.ANTHROPIC_API_KEY }}');
});
