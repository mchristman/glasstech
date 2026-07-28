import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

function extractIndentedBlock(marker, indentation) {
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Expected workflow to contain ${marker.trim()}`);

  const blockLines = [];
  for (const line of workflow.slice(start + marker.length).split('\n')) {
    if (!line.trim()) {
      blockLines.push('');
      continue;
    }

    if (!line.startsWith(indentation)) break;
    blockLines.push(line.slice(indentation.length));
  }

  return blockLines.join('\n').trim();
}

function extractJobCondition() {
  return extractIndentedBlock('    if: |\n', '      ');
}

function extractPermissions() {
  return Object.fromEntries(
    extractIndentedBlock('    permissions:\n', '      ')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [name, value] = line.split(':').map((part) => part.trim());
        return [name, value];
      }),
  );
}

test('Claude workflow requires trusted author association before using the secret-backed action', () => {
  const condition = extractJobCondition();
  const trustedAuthors = 'contains(fromJSON(\'["OWNER","MEMBER","COLLABORATOR"]\'),';

  assert.match(condition, /github\.event_name == 'issue_comment'[\s\S]*github\.event\.comment\.author_association/);
  assert.match(
    condition,
    /github\.event_name == 'pull_request_review_comment'[\s\S]*github\.event\.comment\.author_association/,
  );
  assert.match(condition, /github\.event_name == 'pull_request_review'[\s\S]*github\.event\.review\.author_association/);
  assert.match(condition, /github\.event_name == 'issues'[\s\S]*github\.event\.issue\.author_association/);
  assert.equal(Array.from(condition.matchAll(new RegExp(trustedAuthors.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))).length, 4);
  assert.doesNotMatch(condition, /FIRST_TIMER|FIRST_TIME_CONTRIBUTOR|CONTRIBUTOR|NONE/);
});

test('Claude workflow keeps the GitHub token read-only except for OIDC', () => {
  assert.deepEqual(extractPermissions(), {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});
