import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = path.join(rootDir, 'scripts', 'verify-worker-secrets.mjs');

function runVerifier(secrets) {
  const tempDir = mkdtempSync(path.join(tmpdir(), 'glasstech-secrets-'));
  const secretsPath = path.join(tempDir, 'secrets.json');
  writeFileSync(secretsPath, JSON.stringify(secrets), 'utf8');

  return spawnSync(process.execPath, [scriptPath, secretsPath], {
    cwd: rootDir,
    encoding: 'utf8',
  });
}

test('worker secret verifier accepts deployments with the Resend API key configured', () => {
  const result = runVerifier([{ name: 'RESEND_API_KEY', type: 'secret_text' }]);

  assert.equal(result.status, 0);
});

test('worker secret verifier blocks deployments without the Resend API key', () => {
  const result = runVerifier([{ name: 'OTHER_SECRET', type: 'secret_text' }]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /RESEND_API_KEY/);
  assert.match(result.stderr, /form submissions will fail in production/);
});
