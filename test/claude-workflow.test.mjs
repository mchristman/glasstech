import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8');

function indentedBlockAfter(marker) {
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing workflow marker: ${marker}`);

  const nextTopLevel = workflow.slice(start + marker.length).search(/\n\S/);
  return nextTopLevel === -1
    ? workflow.slice(start)
    : workflow.slice(start, start + marker.length + nextTopLevel);
}

test('Claude workflow only runs on supported mention-capable events', () => {
  const onBlock = indentedBlockAfter('on:\n');

  assert.match(onBlock, /^\s{2}issue_comment:/m);
  assert.match(onBlock, /^\s{2}pull_request_review_comment:/m);
  assert.match(onBlock, /^\s{2}issues:/m);
  assert.match(onBlock, /^\s{2}pull_request_review:/m);
  assert.doesNotMatch(onBlock, /pull_request_target:/);
});

test('Claude job requires an explicit @claude mention from each supported event body', () => {
  const jobIfBlock = indentedBlockAfter('    if: |\n');

  for (const expression of [
    "github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')",
    "github.event_name == 'pull_request_review_comment' && contains(github.event.comment.body, '@claude')",
    "github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude')",
    "github.event_name == 'issues' && contains(github.event.issue.body, '@claude')",
  ]) {
    assert.match(jobIfBlock, new RegExp(expression.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('Claude workflow keeps repository permissions read-only except for OIDC', () => {
  const permissionsBlock = indentedBlockAfter('    permissions:\n');

  assert.match(permissionsBlock, /^\s{6}contents: read$/m);
  assert.match(permissionsBlock, /^\s{6}pull-requests: read$/m);
  assert.match(permissionsBlock, /^\s{6}issues: read$/m);
  assert.match(permissionsBlock, /^\s{6}id-token: write$/m);
  assert.doesNotMatch(permissionsBlock, /^\s{6}(contents|pull-requests|issues): write$/m);
});

test('Claude action uses the repository secret without exposing it through env', () => {
  assert.match(workflow, /uses: anthropics\/claude-code-action@v1/);
  assert.match(workflow, /anthropic_api_key: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/);
  assert.doesNotMatch(workflow, /^\s+ANTHROPIC_API_KEY:/m);
});
