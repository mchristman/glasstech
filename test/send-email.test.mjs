import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { sendEmail } from '../src/lib/sendEmail.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('sendEmail posts the expected Resend payload with defaults and reply-to', async () => {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, init });
    return new Response('', { status: 202 });
  };

  await sendEmail({
    apiKey: 'test-api-key',
    to: 'sales@example.com',
    subject: 'Website inquiry',
    text: 'Inquiry details',
    replyTo: 'visitor@example.com',
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.resend.com/emails');
  assert.equal(requests[0].init.method, 'POST');
  assert.deepEqual(requests[0].init.headers, {
    Authorization: 'Bearer test-api-key',
    'Content-Type': 'application/json',
  });
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    from: 'Glasstech Website <onboarding@resend.dev>',
    to: ['sales@example.com'],
    subject: 'Website inquiry',
    text: 'Inquiry details',
    reply_to: 'visitor@example.com',
  });
});

test('sendEmail uses a configured from address and omits empty reply-to', async () => {
  let requestBody;
  globalThis.fetch = async (_url, init) => {
    requestBody = JSON.parse(init.body);
    return new Response('', { status: 202 });
  };

  await sendEmail({
    apiKey: 'test-api-key',
    fromAddress: 'Glasstech <forms@example.com>',
    to: 'sales@example.com',
    subject: 'Website inquiry',
    text: 'Inquiry details',
  });

  assert.deepEqual(requestBody, {
    from: 'Glasstech <forms@example.com>',
    to: ['sales@example.com'],
    subject: 'Website inquiry',
    text: 'Inquiry details',
  });
});

test('sendEmail includes Resend response details when delivery fails', async () => {
  globalThis.fetch = async () => new Response('invalid api key', { status: 401 });

  await assert.rejects(
    sendEmail({
      apiKey: 'test-api-key',
      to: 'sales@example.com',
      subject: 'Website inquiry',
      text: 'Inquiry details',
    }),
    /Resend API error \(401\): invalid api key/,
  );
});
