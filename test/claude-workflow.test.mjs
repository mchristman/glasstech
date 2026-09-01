import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseDocument } from 'yaml';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflowPath = path.join(rootDir, '.github', 'workflows', 'claude.yml');
const workflowSource = readFileSync(workflowPath, 'utf-8');
const workflowDocument = parseDocument(workflowSource, { uniqueKeys: true });

assert.deepEqual(
  workflowDocument.errors,
  [],
  `Expected ${workflowPath} to parse as valid YAML before asserting its security contract.`,
);

const workflow = workflowDocument.toJS();
const claudeJob = workflow.jobs.claude;
const steps = claudeJob.steps;

test('Claude workflow only listens to supported mention-capable events', () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), [
    'issue_comment',
    'issues',
    'pull_request_review',
    'pull_request_review_comment',
  ]);
  assert.deepEqual(workflow.on.issue_comment.types, ['created']);
  assert.deepEqual(workflow.on.pull_request_review_comment.types, ['created']);
  assert.deepEqual(workflow.on.issues.types, ['opened', 'assigned']);
  assert.deepEqual(workflow.on.pull_request_review.types, ['submitted']);
  assert.equal(workflow.on.pull_request_target, undefined);
});

test('Claude job requires an explicit @claude mention for every event source', () => {
  const condition = claudeJob.if;

  assert.match(condition, /github\.event_name == 'issue_comment'/);
  assert.match(condition, /contains\(github\.event\.comment\.body, '@claude'\)/);
  assert.match(condition, /github\.event_name == 'pull_request_review_comment'/);
  assert.match(condition, /github\.event_name == 'pull_request_review'/);
  assert.match(condition, /contains\(github\.event\.review\.body, '@claude'\)/);
  assert.match(condition, /github\.event_name == 'issues'/);
  assert.match(condition, /contains\(github\.event\.issue\.body, '@claude'\)/);
  assert.doesNotMatch(condition, /pull_request_target/);
});

test('Claude job keeps repository and issue permissions read-only', () => {
  assert.deepEqual(claudeJob.permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});

test('Claude action runs after a shallow checkout using the Anthropic secret', () => {
  const checkoutStep = steps.find((step) => step.uses?.startsWith('actions/checkout@'));
  const claudeStep = steps.find((step) => step.uses?.startsWith('anthropics/claude-code-action@'));

  assert.ok(checkoutStep, 'Claude workflow must check out repository contents before running.');
  assert.ok(claudeStep, 'Claude workflow must invoke the Claude Code action.');
  assert.ok(
    steps.indexOf(checkoutStep) < steps.indexOf(claudeStep),
    'Checkout must run before the Claude Code action.',
  );
  assert.equal(checkoutStep.with?.['fetch-depth'], 1);
  assert.equal(claudeStep.with?.anthropic_api_key, '${{ secrets.ANTHROPIC_API_KEY }}');
});
