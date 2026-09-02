export const TURNSTILE_RESPONSE_FIELD = 'cf-turnstile-response';

interface VerifyTurnstileTokenOptions {
  secretKey: string;
  token: string;
  remoteIp?: string;
}

interface TurnstileVerificationResponse {
  success?: boolean;
  'error-codes'?: string[];
}

export async function verifyTurnstileToken({
  secretKey,
  token,
  remoteIp,
}: VerifyTurnstileTokenOptions): Promise<boolean> {
  const body = new FormData();
  body.set('secret', secretKey);
  body.set('response', token);

  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });

  if (!response.ok) {
    const responseBody = await response.text();
    throw new Error(`Turnstile verification error (${response.status}): ${responseBody}`);
  }

  const result = (await response.json()) as TurnstileVerificationResponse;
  return result.success === true;
}
