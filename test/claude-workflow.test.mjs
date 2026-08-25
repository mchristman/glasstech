import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

function blockBetween(startPattern, endPattern) {
  const match = workflow.match(new RegExp(`${startPattern}([\\s\\S]*?)${endPattern}`, 'm'));
  assert.ok(match, `Expected to find workflow block between ${startPattern} and ${endPattern}`);
  return match[1];
}

test('Claude workflow only listens on explicit mention-capable events', () => {
  const triggers = blockBetween('^on:\\n', '^jobs:\\n');

  for (const eventName of [
    'issue_comment',
    'pull_request_review_comment',
    'issues',
    'pull_request_review',
  ]) {
    assert.match(triggers, new RegExp(`^  ${eventName}:$`, 'm'));
  }

  for (const eventName of ['push', 'pull_request', 'workflow_dispatch', 'schedule']) {
    assert.doesNotMatch(
      triggers,
      new RegExp(`^  ${eventName}:`, 'm'),
      `Claude Code should not run from ${eventName} events because it uses ANTHROPIC_API_KEY.`,
    );
  }
});

test('Claude workflow requires an @claude mention for every event payload', () => {
  const jobCondition = blockBetween('^    if: \\|\\n', '^    runs-on:');

  const requiredMentionGuards = [
    "github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')",
    "github.event_name == 'pull_request_review_comment' && contains(github.event.comment.body, '@claude')",
    "github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude')",
    "github.event_name == 'issues' && contains(github.event.issue.body, '@claude')",
  ];

  for (const guard of requiredMentionGuards) {
    assert.match(jobCondition, new RegExp(escapeRegExp(guard)));
  }

  assert.doesNotMatch(
    jobCondition,
    /github\.event_name == '[^']+'(?! && contains\(github\.event\.(?:comment|review|issue)\.body, '@claude'\))/,
    'Every event_name branch should pair the event check with an @claude body check.',
  );
});

test('Claude workflow keeps secret-backed job permissions read-only', () => {
  assert.match(workflow, /uses: anthropics\/claude-code-action@v1/);
  assert.match(workflow, /anthropic_api_key: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/);

  const permissionsBlock = blockBetween('^    permissions:\\n', '^    steps:');

  assert.match(permissionsBlock, /^      contents: read$/m);
  assert.match(permissionsBlock, /^      pull-requests: read$/m);
  assert.match(permissionsBlock, /^      issues: read$/m);
  assert.match(permissionsBlock, /^      id-token: write$/m);
  assert.doesNotMatch(permissionsBlock, /\bwrite-all\b/);
  assert.doesNotMatch(permissionsBlock, /^      (contents|pull-requests|issues|actions|checks): write$/m);
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
