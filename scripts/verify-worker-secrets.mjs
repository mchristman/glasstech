import { readFileSync } from 'node:fs';

const REQUIRED_SECRETS = ['RESEND_API_KEY'];

const secretsPath = process.argv[2];

if (!secretsPath) {
  console.error('Usage: node scripts/verify-worker-secrets.mjs <wrangler-secret-list-json>');
  process.exit(1);
}

let secrets;

try {
  secrets = JSON.parse(readFileSync(secretsPath, 'utf8'));
} catch (error) {
  console.error(`Failed to read Wrangler secret list from ${secretsPath}: ${error.message}`);
  process.exit(1);
}

if (!Array.isArray(secrets)) {
  console.error('Wrangler secret list output must be a JSON array.');
  process.exit(1);
}

const configuredSecrets = new Set(
  secrets
    .map((secret) => (typeof secret?.name === 'string' ? secret.name : ''))
    .filter(Boolean),
);
const missingSecrets = REQUIRED_SECRETS.filter((name) => !configuredSecrets.has(name));

if (missingSecrets.length > 0) {
  console.error(`Missing required Cloudflare Worker secret(s): ${missingSecrets.join(', ')}`);
  console.error(
    `Configure ${missingSecrets.join(', ')} with "npx wrangler secret put <NAME>" before deploying, or form submissions will fail in production.`,
  );
  process.exit(1);
}
