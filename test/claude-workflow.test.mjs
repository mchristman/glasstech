import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(rootDir, '.github', 'workflows', 'claude.yml'), 'utf-8');

const trustedAuthors = 'contains(fromJSON(\'["OWNER","MEMBER","COLLABORATOR"]\')';
const eventAuthorFields = {
  issue_comment: 'github.event.comment.author_association',
  pull_request_review_comment: 'github.event.comment.author_association',
  pull_request_review: 'github.event.review.author_association',
  issues: 'github.event.issue.author_association',
};

function extractIndentedBlock(headerPattern) {
  const lines = workflow.split('\n');
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  assert.notEqual(headerIndex, -1, `Missing workflow block matching ${headerPattern}`);

  const headerIndent = lines[headerIndex].match(/^\s*/)[0].length;
  const block = [];

  for (const line of lines.slice(headerIndex + 1)) {
    if (!line.trim()) {
      block.push(line);
      continue;
    }

    const indent = line.match(/^\s*/)[0].length;
    if (indent <= headerIndent) break;
    block.push(line);
  }

  return block.join('\n');
}

function parseScalarMap(block) {
  return Object.fromEntries(
    block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^([a-z-]+):\s*([^#]+?)\s*$/i);
        assert.ok(match, `Expected scalar YAML mapping line, got: ${line}`);
        return [match[1], match[2]];
      }),
  );
}

function getConditionForEvent(eventName) {
  const eventIndex = workflow.indexOf(`github.event_name == '${eventName}'`);
  assert.notEqual(eventIndex, -1, `missing Claude trigger for ${eventName}`);

  const nextEventIndex = workflow.indexOf("github.event_name == '", eventIndex + 1);
  return workflow.slice(eventIndex, nextEventIndex === -1 ? undefined : nextEventIndex);
}

test('Claude workflow only runs secret-backed jobs for trusted @claude requests', () => {
  assert.match(workflow, /secrets\.ANTHROPIC_API_KEY/);

  for (const [eventName, authorField] of Object.entries(eventAuthorFields)) {
    const conditionBlock = getConditionForEvent(eventName);

    assert.match(conditionBlock, /@claude/);
    assert.match(conditionBlock, new RegExp(authorField.replaceAll('.', '\\.')));
    assert.ok(
      conditionBlock.includes(trustedAuthors),
      `${eventName} must gate @claude runs to trusted repository participants`,
    );
  }
});

test('Claude workflow keeps secret-backed job permissions read-only except OIDC', () => {
  const permissions = parseScalarMap(extractIndentedBlock(/^\s{4}permissions:\s*$/));

  assert.deepEqual(permissions, {
    contents: 'read',
    'pull-requests': 'read',
    issues: 'read',
    'id-token': 'write',
  });
});
