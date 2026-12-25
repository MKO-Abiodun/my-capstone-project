import { requireUser } from '../http/guards.js';

export function addAuthRoutes(router, { authService, tokenSecret, repository } = {}) {
  if (!router || !authService) throw new TypeError('Auth routes require a router and auth service');

  router.add('POST', '/api/auth/signup', async ({ body }) => {
    const result = await authService.signup(body);
    return { status: 201, body: result };
  });

  router.add('POST', '/api/auth/login', async ({ body }) => {
    const result = await authService.login(body);
    return { status: 200, body: result };
  });

  router.add('GET', '/api/auth/me', async ({ request }) => {
    const user = requireUser(request, { tokenSecret });
    const stored = await repository?.findUserById(user.id);
    return {
      status: 200,
      body: stored
        ? { id: stored.id, name: stored.name, email: stored.email, role: stored.role }
        : user,
    };
  });
}
