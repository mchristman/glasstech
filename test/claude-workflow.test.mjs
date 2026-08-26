import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

function getIndentedBlock(anchor) {
  const lines = workflow.split('\n');
  const startIndex = lines.findIndex((line) => line.trim() === anchor);
  assert.notEqual(startIndex, -1, `Expected to find "${anchor}" block.`);

  const anchorIndent = lines[startIndex].match(/^\s*/)[0].length;
  const block = [];

  for (const line of lines.slice(startIndex + 1)) {
    if (!line.trim()) continue;

    const indent = line.match(/^\s*/)[0].length;
    if (indent <= anchorIndent) break;
    block.push(line.trim());
  }

  return block;
}

test('Claude workflow is only started by supported comment and issue events', () => {
  assert.match(workflow, /^\s{2}issue_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}pull_request_review_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}issues:\n\s{4}types: \[opened, assigned\]/m);
  assert.match(workflow, /^\s{2}pull_request_review:\n\s{4}types: \[submitted\]/m);
  assert.doesNotMatch(workflow, /^\s{2}pull_request_target:/m);
});

test('Claude job requires an explicit @claude mention for every event path', () => {
  const jobIf = getIndentedBlock('if: |').join(' ');

  assert.match(
    jobIf,
    /github\.event_name == 'issue_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    jobIf,
    /github\.event_name == 'pull_request_review_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    jobIf,
    /github\.event_name == 'pull_request_review' && contains\(github\.event\.review\.body, '@claude'\)/,
  );
  assert.match(jobIf, /github\.event_name == 'issues' && contains\(github\.event\.issue\.body, '@claude'\)/);
});

test('Claude job keeps repository permissions read-only except OIDC token minting', () => {
  const permissions = getIndentedBlock('permissions:');

  assert.deepEqual(permissions, ['contents: read', 'pull-requests: read', 'issues: read', 'id-token: write']);
});

test('Claude job uses the configured Anthropic secret with a shallow checkout', () => {
  assert.match(workflow, /^\s{10}fetch-depth: 1$/m);
  assert.match(workflow, /^\s{8}uses: anthropics\/claude-code-action@v1$/m);
  assert.match(workflow, /^\s{10}anthropic_api_key: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}$/m);
});
