import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { sendEmail } from '../src/lib/sendEmail.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('sendEmail posts the expected Resend payload with safe defaults', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return new Response('', { status: 202 });
  };

  await sendEmail({
    apiKey: 'test-api-key',
    to: 'sales@example.com',
    subject: 'New inquiry',
    text: 'Customer message',
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.resend.com/emails');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer test-api-key');
  assert.equal(requests[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    from: 'Glasstech Website <onboarding@resend.dev>',
    to: ['sales@example.com'],
    subject: 'New inquiry',
    text: 'Customer message',
  });
});

test('sendEmail includes configured sender and reply-to headers', async () => {
  let payload;
  globalThis.fetch = async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('', { status: 202 });
  };

  await sendEmail({
    apiKey: 'test-api-key',
    fromAddress: 'Glasstech Sales <sales@example.com>',
    to: 'support@example.com',
    subject: 'Tooling questionnaire',
    text: 'Questionnaire details',
    replyTo: 'customer@example.com',
  });

  assert.deepEqual(payload, {
    from: 'Glasstech Sales <sales@example.com>',
    to: ['support@example.com'],
    subject: 'Tooling questionnaire',
    text: 'Questionnaire details',
    reply_to: 'customer@example.com',
  });
});

test('sendEmail reports Resend failures with status and response body', async () => {
  globalThis.fetch = async () => new Response('invalid sender', { status: 422 });

  await assert.rejects(
    sendEmail({
      apiKey: 'test-api-key',
      to: 'sales@example.com',
      subject: 'New inquiry',
      text: 'Customer message',
    }),
    /Resend API error \(422\): invalid sender/,
  );
});
