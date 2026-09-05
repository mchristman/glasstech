import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

function indentedMapping(label, indent) {
  const pattern = new RegExp(`^ {${indent}}${label}:\\n((?:^ {${indent + 2}}[^\\n]+\\n?)+)`, 'm');
  const match = workflow.match(pattern);
  assert.ok(match, `Expected to find ${label} mapping`);

  return Object.fromEntries(
    match[1]
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [key, ...value] = line.trim().split(/:\s*/);
        return [key, value.join(': ')];
      }),
  );
}

test('Claude workflow is limited to explicit issue, comment, and review triggers', () => {
  assert.match(workflow, /^  issue_comment:\n    types: \[created\]/m);
  assert.match(workflow, /^  pull_request_review_comment:\n    types: \[created\]/m);
  assert.match(workflow, /^  pull_request_review:\n    types: \[submitted\]/m);
  assert.match(workflow, /^  issues:\n    types: \[opened, assigned\]/m);

  assert.doesNotMatch(workflow, /^  pull_request:/m);
  assert.doesNotMatch(workflow, /^  pull_request_target:/m);
});

test('Claude job requires an explicit @claude request on every supported event payload', () => {
  const jobCondition = workflow.match(/^    if: \|\n([\s\S]*?)^    runs-on:/m)?.[1];
  assert.ok(jobCondition, 'Expected claude job to have a multiline if condition');

  assert.match(
    jobCondition,
    /\(github\.event_name == 'issue_comment' && contains\(github\.event\.comment\.body, '@claude'\)\)/,
  );
  assert.match(
    jobCondition,
    /\(github\.event_name == 'pull_request_review_comment' && contains\(github\.event\.comment\.body, '@claude'\)\)/,
  );
  assert.match(
    jobCondition,
    /\(github\.event_name == 'pull_request_review' && contains\(github\.event\.review\.body, '@claude'\)\)/,
  );
  assert.match(
    jobCondition,
    /\(github\.event_name == 'issues' && contains\(github\.event\.issue\.body, '@claude'\)\)/,
  );
});

test('Claude job keeps repository token permissions least-privileged', () => {
  assert.deepEqual(indentedMapping('permissions', 4), {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});

test('Claude action checks out a shallow repository before using the Anthropic secret', () => {
  const checkoutIndex = workflow.indexOf('uses: actions/checkout@v4');
  const claudeActionIndex = workflow.indexOf('uses: anthropics/claude-code-action@v1');

  assert.notEqual(checkoutIndex, -1, 'Expected actions/checkout@v4 step');
  assert.notEqual(claudeActionIndex, -1, 'Expected anthropics/claude-code-action@v1 step');
  assert.ok(checkoutIndex < claudeActionIndex, 'Checkout must run before Claude receives repository context');
  assert.match(workflow, /^          fetch-depth: 1$/m);
  assert.match(workflow, /^          anthropic_api_key: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}$/m);
});
