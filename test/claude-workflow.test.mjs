import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

const trustedAssociationsExpression = 'fromJSON(\'["OWNER","MEMBER","COLLABORATOR"]\')';

function normalizeExpression(value) {
  return value.replace(/\s+/g, ' ');
}

function extractClaudeJobCondition() {
  const match = workflow.match(/^\s+if:\s+\|\n(?<condition>(?: {6}.+\n?)+)/m);
  assert.ok(match?.groups?.condition, 'Claude job must declare a multiline job-level if condition.');

  return normalizeExpression(match.groups.condition);
}

function assertTrustedTriggerBranch(condition, { eventName, bodyPath, authorAssociationPath }) {
  const branchPattern = new RegExp(
    [
      `github\\.event_name == '${eventName}'`,
      `contains\\(${bodyPath.replaceAll('.', '\\.')}, '@claude'\\)`,
      `contains\\(${trustedAssociationsExpression.replace(/[()[\]"]/g, '\\$&')}, ${authorAssociationPath.replaceAll('.', '\\.')}\\)`,
    ].join('.*'),
  );

  assert.match(
    condition,
    branchPattern,
    `${eventName} trigger must require both an @claude mention and a trusted author association.`,
  );
}

test('Claude workflow gates secret-backed triggers to trusted GitHub authors', () => {
  assert.match(
    workflow,
    /anthropic_api_key:\s+\$\{\{\s*secrets\.ANTHROPIC_API_KEY\s*\}\}/,
    'This workflow passes a repository secret to the Claude action, so trigger gating must stay strict.',
  );

  const condition = extractClaudeJobCondition();

  for (const disallowedAssociation of ['CONTRIBUTOR', 'FIRST_TIMER', 'FIRST_TIME_CONTRIBUTOR', 'NONE']) {
    assert.doesNotMatch(
      condition,
      new RegExp(`\\b${disallowedAssociation}\\b`),
      `${disallowedAssociation} must not be allowed to trigger the secret-backed Claude job.`,
    );
  }

  assertTrustedTriggerBranch(condition, {
    eventName: 'issue_comment',
    bodyPath: 'github.event.comment.body',
    authorAssociationPath: 'github.event.comment.author_association',
  });
  assertTrustedTriggerBranch(condition, {
    eventName: 'pull_request_review_comment',
    bodyPath: 'github.event.comment.body',
    authorAssociationPath: 'github.event.comment.author_association',
  });
  assertTrustedTriggerBranch(condition, {
    eventName: 'pull_request_review',
    bodyPath: 'github.event.review.body',
    authorAssociationPath: 'github.event.review.author_association',
  });
  assertTrustedTriggerBranch(condition, {
    eventName: 'issues',
    bodyPath: 'github.event.issue.body',
    authorAssociationPath: 'github.event.issue.author_association',
  });
});
