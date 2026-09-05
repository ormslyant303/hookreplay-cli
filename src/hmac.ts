import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIX = 'sha256=';

export function signBody(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

export function signatureHeader(secret: string, body: string): string {
  return `${PREFIX}${signBody(secret, body)}`;
}

export function verifySignature(secret: string, body: string, header: string): boolean {
  if (!header.startsWith(PREFIX)) {
    return false;
  }
  const provided = header.slice(PREFIX.length);
  const expected = signBody(secret, body);
  const providedBuffer = Buffer.from(provided, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return timingSafeEqual(providedBuffer, expectedBuffer);
}
