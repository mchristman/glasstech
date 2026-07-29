import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8');

function extractClaudeJobIf() {
  const match = workflow.match(/jobs:\s*\n\s+claude:\s*\n\s+if:\s+\|\s*\n([\s\S]*?)\n\s+runs-on:/);
  assert.ok(match, 'Claude workflow must define a multiline jobs.claude.if guard.');
  return match[1].replace(/\s+/g, ' ').trim();
}

function assertTrustedMentionGuard(jobIf, eventName, bodyPath, authorPath) {
  const trustedAuthors = `contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), ${authorPath})`;
  const expected = [
    `github.event_name == '${eventName}'`,
    `contains(${bodyPath}, '@claude')`,
    trustedAuthors,
  ].join(' && ');

  assert.ok(
    jobIf.includes(expected),
    `${eventName} must require both an @claude mention and trusted author association before secrets are exposed.`,
  );
}

test('Claude workflow only exposes its secret-backed action to trusted @claude requests', () => {
  const jobIf = extractClaudeJobIf();

  assertTrustedMentionGuard(
    jobIf,
    'issue_comment',
    'github.event.comment.body',
    'github.event.comment.author_association',
  );
  assertTrustedMentionGuard(
    jobIf,
    'pull_request_review_comment',
    'github.event.comment.body',
    'github.event.comment.author_association',
  );
  assertTrustedMentionGuard(
    jobIf,
    'pull_request_review',
    'github.event.review.body',
    'github.event.review.author_association',
  );
  assertTrustedMentionGuard(
    jobIf,
    'issues',
    'github.event.issue.body',
    'github.event.issue.author_association',
  );
});
