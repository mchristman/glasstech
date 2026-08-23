import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEmail } from '../src/lib/sendEmail.ts';

function mockFetch(t, handler) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
}

test('sendEmail posts the expected Resend payload with default sender and reply-to', async (t) => {
  const requests = [];
  mockFetch(t, async (url, init) => {
    requests.push({ url, init });
    return new Response('', { status: 202 });
  });

  await sendEmail({
    apiKey: 'test-api-key',
    to: 'sales@example.com',
    subject: 'Website inquiry',
    text: 'Hello from a customer',
    replyTo: 'customer@example.com',
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.resend.com/emails');
  assert.equal(requests[0].init.method, 'POST');
  assert.equal(requests[0].init.headers.Authorization, 'Bearer test-api-key');
  assert.equal(requests[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    from: 'Glasstech Website <onboarding@resend.dev>',
    to: ['sales@example.com'],
    subject: 'Website inquiry',
    text: 'Hello from a customer',
    reply_to: 'customer@example.com',
  });
});

test('sendEmail uses a configured sender and omits blank reply-to', async (t) => {
  let payload;
  mockFetch(t, async (_url, init) => {
    payload = JSON.parse(init.body);
    return new Response('', { status: 200 });
  });

  await sendEmail({
    apiKey: 'test-api-key',
    fromAddress: 'Glasstech Sales <sales@example.com>',
    to: 'recipient@example.com',
    subject: 'Tooling questionnaire',
    text: 'Questionnaire details',
  });

  assert.deepEqual(payload, {
    from: 'Glasstech Sales <sales@example.com>',
    to: ['recipient@example.com'],
    subject: 'Tooling questionnaire',
    text: 'Questionnaire details',
  });
});

test('sendEmail throws with Resend status and body when delivery fails', async (t) => {
  mockFetch(t, async () => new Response('invalid api key', { status: 401 }));

  await assert.rejects(
    sendEmail({
      apiKey: 'bad-api-key',
      to: 'recipient@example.com',
      subject: 'Website inquiry',
      text: 'Hello',
    }),
    /Resend API error \(401\): invalid api key/,
  );
});
