import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'yaml';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = parse(readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8'));
const claudeJob = workflow.jobs.claude;

function normalizeExpression(expression) {
  return expression.replace(/\s+/g, ' ').trim();
}

function collectStrings(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectStrings);
  return [];
}

test('Claude workflow only runs for supported explicit request events', () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), [
    'issue_comment',
    'issues',
    'pull_request_review',
    'pull_request_review_comment',
  ]);
  assert.equal(workflow.on.issue_comment.types[0], 'created');
  assert.equal(workflow.on.pull_request_review_comment.types[0], 'created');
  assert.equal(workflow.on.pull_request_review.types[0], 'submitted');
  assert.deepEqual(workflow.on.issues.types, ['opened', 'assigned']);
  assert.equal(workflow.on.pull_request_target, undefined);

  const condition = normalizeExpression(claudeJob.if);
  assert.match(
    condition,
    /github\.event_name == 'issue_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    condition,
    /github\.event_name == 'pull_request_review_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    condition,
    /github\.event_name == 'pull_request_review' && contains\(github\.event\.review\.body, '@claude'\)/,
  );
  assert.match(
    condition,
    /github\.event_name == 'issues' && contains\(github\.event\.issue\.body, '@claude'\)/,
  );
});

test('Claude workflow keeps repository permissions read-only except OIDC token minting', () => {
  assert.deepEqual(claudeJob.permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });

  const writePermissions = Object.entries(claudeJob.permissions).filter(
    ([scope, access]) => access === 'write' && scope !== 'id-token',
  );
  assert.deepEqual(writePermissions, []);
});

test('Claude workflow uses the Anthropic secret only for the Claude action', () => {
  const steps = claudeJob.steps;
  const checkoutStepIndex = steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'));
  const claudeStepIndex = steps.findIndex((step) =>
    step.uses?.startsWith('anthropics/claude-code-action@'),
  );
  const checkoutStep = steps[checkoutStepIndex];
  const claudeStep = steps[claudeStepIndex];

  assert.ok(checkoutStep, 'checkout step is required before invoking Claude');
  assert.equal(checkoutStep.with['fetch-depth'], 1);
  assert.ok(claudeStep, 'Claude action step is required');
  assert.ok(checkoutStepIndex < claudeStepIndex, 'checkout must run before the Claude action');
  assert.equal(claudeStep.with.anthropic_api_key, '${{ secrets.ANTHROPIC_API_KEY }}');

  const secretReferences = collectStrings(workflow).filter((value) => value.includes('secrets.'));
  assert.deepEqual(secretReferences, ['${{ secrets.ANTHROPIC_API_KEY }}']);
});
