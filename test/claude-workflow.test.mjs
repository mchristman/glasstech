import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github/workflows/claude.yml'), 'utf-8').replace(
  /\r\n/g,
  '\n',
);

test('Claude workflow only runs for explicit @claude requests on supported discussion events', () => {
  assert.match(workflow, /^\s{2}issue_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}pull_request_review_comment:\n\s{4}types: \[created\]/m);
  assert.match(workflow, /^\s{2}issues:\n\s{4}types: \[opened, assigned\]/m);
  assert.match(workflow, /^\s{2}pull_request_review:\n\s{4}types: \[submitted\]/m);
  assert.doesNotMatch(workflow, /^\s{2}pull_request_target:/m);

  assert.match(
    workflow,
    /github\.event_name == 'issue_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    workflow,
    /github\.event_name == 'pull_request_review_comment' && contains\(github\.event\.comment\.body, '@claude'\)/,
  );
  assert.match(
    workflow,
    /github\.event_name == 'pull_request_review' && contains\(github\.event\.review\.body, '@claude'\)/,
  );
  assert.match(
    workflow,
    /github\.event_name == 'issues' && contains\(github\.event\.issue\.body, '@claude'\)/,
  );
});

test('Claude workflow keeps repository token permissions narrow', () => {
  assert.match(workflow, /^\s{6}contents: read$/m);
  assert.match(workflow, /^\s{6}pull-requests: read$/m);
  assert.match(workflow, /^\s{6}issues: read$/m);
  assert.match(workflow, /^\s{6}id-token: write$/m);

  assert.doesNotMatch(workflow, /^\s{6}contents: write$/m);
  assert.doesNotMatch(workflow, /^\s{6}pull-requests: write$/m);
  assert.doesNotMatch(workflow, /^\s{6}issues: write$/m);
});

test('Claude workflow uses shallow checkout and the Anthropic secret', () => {
  assert.match(workflow, /uses: actions\/checkout@v4/);
  assert.match(workflow, /^\s{10}fetch-depth: 1$/m);
  assert.match(workflow, /uses: anthropics\/claude-code-action@v1/);
  assert.match(workflow, /anthropic_api_key: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/);
});
