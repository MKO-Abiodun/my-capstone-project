import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';
import { newId } from '../domain/ids.js';

const ROLES = new Set(['attendee', 'organizer', 'staff']);

export function createAuthService({ repository, tokenSecret } = {}) {
  if (!repository) throw new TypeError('An auth service requires a repository');

  return {
    async signup({ email, password, role = 'attendee' } = {}) {
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        throw new DomainError('VALIDATION', 'A valid email is required');
      }
      if (typeof password !== 'string' || password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters');
      }
      if (!ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'role must be one of: attendee, organizer, staff');
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (await repository.findUserByEmail(normalizedEmail)) {
        throw new DomainError('EMAIL_TAKEN', 'Email is already registered');
      }
      const user = {
        id: newId(),
        name: normalizedEmail.split('@')[0],
        email: normalizedEmail,
        role,
        passwordHash: hashPassword(password),
      };
      await repository.saveUser(user);
      return { user: publicUser(user), token: createToken(user) };

      function createToken(record) {
        return signToken({
          sub: record.id,
          email: record.email,
          name: record.name,
          role: record.role,
        }, { secret: tokenSecret });
      }
    },

    async login({ email, password } = {}) {
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const user = await repository.findUserByEmail(normalizedEmail);
      if (!user || typeof password !== 'string' || !verifyPassword(password, user.passwordHash)) {
        throw new DomainError('INVALID_CREDENTIALS', 'Invalid email or password');
      }
      const token = signToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      }, { secret: tokenSecret });
      return { user: publicUser(user), token };
    },
  };
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
