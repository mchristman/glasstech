import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { sendEmail } from '../../lib/sendEmail';
import { TURNSTILE_RESPONSE_FIELD, verifyTurnstileToken } from '../../lib/turnstile';

export const prerender = false;

const CONTACT_EMAIL = 'michael.d.christman@gmail.com';

function getField(formData: FormData, name: string): string {
  return String(formData.get(name) ?? '').trim();
}

export const POST: APIRoute = async ({ request }) => {
  const apiKey = (env as any).RESEND_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Email service is not configured.' }), { status: 500 });
  }

  const turnstileSecretKey = (env as any).TURNSTILE_SECRET_KEY;
  if (!turnstileSecretKey) {
    return new Response(JSON.stringify({ error: 'Human verification is not configured.' }), { status: 500 });
  }

  const formData = await request.formData();
  const name = getField(formData, 'name');
  const company = getField(formData, 'company');
  const country = getField(formData, 'country');
  const product = getField(formData, 'product');
  const email = getField(formData, 'email');
  const phone = getField(formData, 'phone');
  const message = getField(formData, 'message');

  if (!name || !company || !country || !email || !phone) {
    return new Response(JSON.stringify({ error: 'Missing required fields.' }), { status: 400 });
  }

  const turnstileToken = getField(formData, TURNSTILE_RESPONSE_FIELD);
  if (!turnstileToken) {
    return new Response(JSON.stringify({ error: 'Human verification is required.' }), { status: 400 });
  }

  try {
    const verified = await verifyTurnstileToken({
      secretKey: turnstileSecretKey,
      token: turnstileToken,
      remoteIp: request.headers.get('CF-Connecting-IP') ?? undefined,
    });

    if (!verified) {
      return new Response(JSON.stringify({ error: 'Human verification failed.' }), { status: 400 });
    }
  } catch (error) {
    console.error('Failed to verify contact form Turnstile token', error);
    return new Response(JSON.stringify({ error: 'Failed to verify human check.' }), { status: 502 });
  }

  const lines = [
    'Glasstech Website Contact Form',
    '==============================',
    '',
    `Name: ${name}`,
    `Company: ${company}`,
    `Country: ${country}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
  ];

  if (product) {
    lines.push(`Product Line: ${product}`);
  }

  if (message) {
    lines.push('', 'Message:', message);
  }

  try {
    await sendEmail({
      apiKey,
      fromAddress: (env as any).FROM_EMAIL,
      to: CONTACT_EMAIL,
      subject: `Glasstech Website Inquiry from ${name}`,
      text: lines.join('\n'),
      replyTo: email,
    });
  } catch (error) {
    console.error('Failed to send contact form email', error);
    return new Response(JSON.stringify({ error: 'Failed to send message.' }), { status: 502 });
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};
