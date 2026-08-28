import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8');

function claudeJobIfExpression() {
  const match = workflow.match(/\n  claude:\n    if: \|\n(?<expression>(?: {6}.*\n)+)    runs-on:/);

  assert.ok(match?.groups?.expression, 'claude job should define a multiline if condition');

  return match.groups.expression.replace(/^ {6}/gm, '').trim();
}

const ifExpression = claudeJobIfExpression();
const trustedAssociations = '["OWNER","MEMBER","COLLABORATOR"]';

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertTrustedAuthorGate(authorAssociationPath) {
  assert.match(
    ifExpression,
    new RegExp(
      `contains\\(fromJSON\\('${escapeRegExp(trustedAssociations)}'\\), ${escapeRegExp(authorAssociationPath)}\\)`,
    ),
  );
}

function assertMentionGate(eventName, bodyPath) {
  assert.match(ifExpression, new RegExp(`github\\.event_name == '${eventName}'`));
  assert.match(ifExpression, new RegExp(`contains\\(${escapeRegExp(bodyPath)}, '@claude'\\)`));
}

test('Claude workflow is only exposed through explicit mention triggers', () => {
  assert.match(workflow, /^\s{2}issue_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}pull_request_review_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}pull_request_review:\n\s{4}types: \[submitted\]/m);
  assert.match(workflow, /^\s{2}issues:\n\s{4}types: \[opened, assigned\]/m);
  assert.doesNotMatch(workflow, /^\s{2}pull_request_target:/m);

  assertMentionGate('issue_comment', 'github.event.comment.body');
  assertMentionGate('pull_request_review_comment', 'github.event.comment.body');
  assertMentionGate('pull_request_review', 'github.event.review.body');
  assertMentionGate('issues', 'github.event.issue.body');
});

test('Claude workflow requires trusted authors before using the Anthropic secret', () => {
  assert.match(workflow, /anthropic_api_key:\s*\$\{\{\s*secrets\.ANTHROPIC_API_KEY\s*\}\}/);

  assertTrustedAuthorGate('github.event.comment.author_association');
  assertTrustedAuthorGate('github.event.review.author_association');
  assertTrustedAuthorGate('github.event.issue.author_association');
});

test('Claude workflow keeps repository permissions read-only except OIDC', () => {
  const match = workflow.match(/\n    permissions:\n(?<permissions>(?: {6}.+\n)+)(?:[ \t]*\n)?    steps:/);

  assert.ok(match?.groups?.permissions, 'claude job should declare explicit permissions');

  const permissions = match.groups.permissions;
  assert.match(permissions, /^\s{6}contents: read$/m);
  assert.match(permissions, /^\s{6}pull-requests: read$/m);
  assert.match(permissions, /^\s{6}issues: read$/m);
  assert.match(permissions, /^\s{6}id-token: write$/m);
  assert.doesNotMatch(permissions, /^\s{6}(contents|pull-requests|issues): write$/m);
});

test('Claude workflow checks out a shallow copy before running the action', () => {
  assert.match(workflow, /uses: actions\/checkout@v4/);
  assert.match(workflow, /fetch-depth: 1/);
  assert.match(workflow, /uses: anthropics\/claude-code-action@v1/);
});
