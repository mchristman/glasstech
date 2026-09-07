import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'yaml';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = parse(readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8'));
const triggerConfig = workflow.on;
const claudeJob = workflow.jobs.claude;

test('Claude workflow only exposes the intended mention-gated event triggers', () => {
  assert.deepEqual(Object.keys(triggerConfig).sort(), [
    'issue_comment',
    'issues',
    'pull_request_review',
    'pull_request_review_comment',
  ]);

  assert.deepEqual(triggerConfig.issue_comment.types, ['created']);
  assert.deepEqual(triggerConfig.pull_request_review_comment.types, ['created']);
  assert.deepEqual(triggerConfig.pull_request_review.types, ['submitted']);
  assert.deepEqual(triggerConfig.issues.types, ['opened', 'assigned']);
  assert.equal(
    Object.hasOwn(triggerConfig, 'pull_request_target'),
    false,
    'Claude must not run from pull_request_target, which would expose secrets to fork-controlled code.',
  );
});

test('Claude job requires an explicit @claude mention for every supported trigger', () => {
  const condition = claudeJob.if;

  for (const expected of [
    "github.event_name == 'issue_comment'",
    "contains(github.event.comment.body, '@claude')",
    "github.event_name == 'pull_request_review_comment'",
    "github.event_name == 'pull_request_review'",
    "contains(github.event.review.body, '@claude')",
    "github.event_name == 'issues'",
    "contains(github.event.issue.body, '@claude')",
  ]) {
    assert.match(condition, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('Claude job keeps repository permissions narrow', () => {
  assert.deepEqual(claudeJob.permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });

  const writeScopes = Object.entries(claudeJob.permissions)
    .filter(([, value]) => value === 'write')
    .map(([scope]) => scope);

  assert.deepEqual(writeScopes, ['id-token']);
});

test('Claude action runs after a shallow checkout and uses the Anthropic secret', () => {
  const checkoutIndex = claudeJob.steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'));
  const claudeIndex = claudeJob.steps.findIndex((step) => step.uses?.startsWith('anthropics/claude-code-action@'));

  assert.notEqual(checkoutIndex, -1, 'workflow should check out the repository before invoking Claude');
  assert.notEqual(claudeIndex, -1, 'workflow should invoke the Claude Code action');
  assert.ok(checkoutIndex < claudeIndex, 'checkout must run before the Claude Code action');
  assert.equal(claudeJob.steps[checkoutIndex].with['fetch-depth'], 1);
  assert.equal(
    claudeJob.steps[claudeIndex].with.anthropic_api_key,
    '${{ secrets.ANTHROPIC_API_KEY }}',
  );
});
