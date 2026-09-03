import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'yaml';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = parse(readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8'));
const claudeJob = workflow.jobs.claude;

test('Claude workflow listens only to explicit mention-capable events', () => {
  assert.deepEqual(
    Object.keys(workflow.on).sort(),
    ['issue_comment', 'issues', 'pull_request_review', 'pull_request_review_comment'],
  );
  assert.equal(workflow.on.pull_request_target, undefined);
  assert.deepEqual(workflow.on.issue_comment.types, ['created']);
  assert.deepEqual(workflow.on.pull_request_review_comment.types, ['created']);
  assert.deepEqual(workflow.on.issues.types, ['opened', 'assigned']);
  assert.deepEqual(workflow.on.pull_request_review.types, ['submitted']);
});

test('Claude workflow requires an explicit @claude mention for every trigger', () => {
  const condition = claudeJob.if;

  assert.match(condition, /github\.event_name == 'issue_comment' && contains\(github\.event\.comment\.body, '@claude'\)/);
  assert.match(
    condition,
    /github\.event_name == 'pull_request_review_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(condition, /github\.event_name == 'pull_request_review' && contains\(github\.event\.review\.body, '@claude'\)/);
  assert.match(condition, /github\.event_name == 'issues' && contains\(github\.event\.issue\.body, '@claude'\)/);
});

test('Claude workflow grants narrow repository permissions', () => {
  assert.deepEqual(claudeJob.permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});

test('Claude workflow checks out shallow code before invoking the secret-backed action', () => {
  const [checkoutStep, claudeStep] = claudeJob.steps;

  assert.equal(checkoutStep.uses, 'actions/checkout@v4');
  assert.equal(checkoutStep.with['fetch-depth'], 1);
  assert.equal(claudeStep.uses, 'anthropics/claude-code-action@v1');
  assert.equal(claudeStep.with.anthropic_api_key, '${{ secrets.ANTHROPIC_API_KEY }}');
});
