import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function requireUser(request, { tokenSecret } = {}) {
  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string') {
    throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  }
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  if (!match) throw new DomainError('UNAUTHENTICATED', 'Authentication required');

  let payload;
  try {
    payload = verifyToken(match[1], { secret: tokenSecret });
  } catch {
    throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  }
  if (!payload.sub || !payload.role) {
    throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  }
  return { id: payload.sub, role: payload.role, email: payload.email, name: payload.name };
}

export function requireRole(user, role) {
  const roles = Array.isArray(role) ? role : [role];
  if (!roles.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 'You do not have permission for this action');
  }
  return user;
}
