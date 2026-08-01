import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { sendEmail } from '../src/lib/sendEmail.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(handler) {
  globalThis.fetch = async (...args) => handler(...args);
}

test('sendEmail posts the expected Resend payload with the default sender', async () => {
  let request;
  mockFetch(async (url, options) => {
    request = { url, options };
    return new Response('', { status: 202 });
  });

  await sendEmail({
    apiKey: 'test-api-key',
    to: 'sales@example.com',
    subject: 'Quote request',
    text: 'Please contact me.',
    replyTo: 'buyer@example.com',
  });

  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer test-api-key');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), {
    from: 'Glasstech Website <onboarding@resend.dev>',
    to: ['sales@example.com'],
    subject: 'Quote request',
    text: 'Please contact me.',
    reply_to: 'buyer@example.com',
  });
});

test('sendEmail uses a configured sender and omits reply_to when absent', async () => {
  let payload;
  mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('', { status: 202 });
  });

  await sendEmail({
    apiKey: 'test-api-key',
    fromAddress: 'Glasstech Sales <sales@example.com>',
    to: 'contact@example.com',
    subject: 'Follow up',
    text: 'Thanks',
  });

  assert.equal(payload.from, 'Glasstech Sales <sales@example.com>');
  assert.equal(Object.hasOwn(payload, 'reply_to'), false);
});

test('sendEmail reports Resend error status and body', async () => {
  mockFetch(async () => new Response('invalid api key', { status: 401 }));

  await assert.rejects(
    sendEmail({
      apiKey: 'bad-api-key',
      to: 'sales@example.com',
      subject: 'Quote request',
      text: 'Please contact me.',
    }),
    /Resend API error \(401\): invalid api key/,
  );
});
