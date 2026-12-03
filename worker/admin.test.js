import { describe, it, expect } from 'vitest';
import { checkAuth } from './admin.js';

const env = { ADMIN_SECRET: 'admin-secret-for-vitest-only' };
const req = (auth) =>
  new Request('https://example.test/admin/cookies', {
    headers: auth === undefined ? {} : { Authorization: auth },
  });

describe('checkAuth', () => {
  it('accepts the correct bearer token', () => {
    expect(checkAuth(req(`Bearer ${env.ADMIN_SECRET}`), env)).toBe(true);
  });

  it('rejects a wrong, missing or malformed token', () => {
    expect(checkAuth(req('Bearer wrong'), env)).toBe(false);
    expect(checkAuth(req(), env)).toBe(false);
    expect(checkAuth(req(env.ADMIN_SECRET), env)).toBe(false);
    expect(checkAuth(req('Bearer '), env)).toBe(false);
  });

  it('rejects everything when ADMIN_SECRET is not configured', () => {
    expect(checkAuth(req('Bearer '), {})).toBe(false);
    expect(checkAuth(req('Bearer anything'), {})).toBe(false);
  });
});
