import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { sendEmail } from '../src/lib/sendEmail.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(handler) {
  const calls = [];

  globalThis.fetch = async (...args) => {
    calls.push(args);
    return handler(...args);
  };

  return calls;
}

test('sendEmail posts the expected Resend payload with default sender and reply-to', async () => {
  const calls = mockFetch(async () => new Response('', { status: 200 }));

  await sendEmail({
    apiKey: 'test-api-key',
    to: 'sales@example.com',
    subject: 'Website inquiry',
    text: 'Customer message',
    replyTo: 'customer@example.com',
  });

  assert.equal(calls.length, 1);
  const [url, options] = calls[0];

  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(options.method, 'POST');
  assert.deepEqual(options.headers, {
    Authorization: 'Bearer test-api-key',
    'Content-Type': 'application/json',
  });
  assert.deepEqual(JSON.parse(options.body), {
    from: 'Glasstech Website <onboarding@resend.dev>',
    to: ['sales@example.com'],
    subject: 'Website inquiry',
    text: 'Customer message',
    reply_to: 'customer@example.com',
  });
});

test('sendEmail uses configured sender and omits reply-to when none is provided', async () => {
  const calls = mockFetch(async () => new Response('', { status: 202 }));

  await sendEmail({
    apiKey: 'test-api-key',
    fromAddress: 'Glasstech <noreply@example.com>',
    to: 'support@example.com',
    subject: 'Tooling questionnaire',
    text: 'Questionnaire body',
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0][1].body), {
    from: 'Glasstech <noreply@example.com>',
    to: ['support@example.com'],
    subject: 'Tooling questionnaire',
    text: 'Questionnaire body',
  });
});

test('sendEmail throws a useful error when Resend rejects the request', async () => {
  mockFetch(async () => new Response('invalid api key', { status: 401 }));

  await assert.rejects(
    sendEmail({
      apiKey: 'bad-api-key',
      to: 'sales@example.com',
      subject: 'Website inquiry',
      text: 'Customer message',
    }),
    /Resend API error \(401\): invalid api key/,
  );
});
