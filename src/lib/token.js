import { createHmac, timingSafeEqual } from 'node:crypto';

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

function parseBase64url(value) {
  return Buffer.from(value, 'base64url');
}

function getSecret(secret) {
  const selected = secret ?? process.env.TOKEN_SECRET ?? process.env.JWT_SECRET;
  if (!selected) return 'development-only-change-me';
  return selected;
}

export function signToken(payload, {
  secret,
  expiresInSeconds = 60 * 60 * 24,
  nowSeconds = Math.floor(Date.now() / 1000),
} = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Token payload must be an object');
  }
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: nowSeconds, exp: nowSeconds + expiresInSeconds };
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(body));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac('sha256', getSecret(secret)).update(signingInput).digest();
  return `${signingInput}.${signature.toString('base64url')}`;
}

export function verifyToken(token, { secret, nowSeconds = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof token !== 'string') throw new Error('UNAUTHENTICATED');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('UNAUTHENTICATED');

  let header;
  let payload;
  try {
    header = JSON.parse(parseBase64url(parts[0]).toString('utf8'));
    payload = JSON.parse(parseBase64url(parts[1]).toString('utf8'));
  } catch {
    throw new Error('UNAUTHENTICATED');
  }
  if (!header || header.alg !== 'HS256') throw new Error('UNAUTHENTICATED');

  const signingInput = `${parts[0]}.${parts[1]}`;
  const actual = createHmac('sha256', getSecret(secret)).update(signingInput).digest();
  let supplied;
  try {
    supplied = parseBase64url(parts[2]);
  } catch {
    throw new Error('UNAUTHENTICATED');
  }
  if (supplied.length !== actual.length || !timingSafeEqual(supplied, actual)) {
    throw new Error('UNAUTHENTICATED');
  }
  if (!payload || typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('UNAUTHENTICATED');
  }
  return payload;
}
