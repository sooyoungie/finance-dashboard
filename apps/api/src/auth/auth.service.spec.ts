import { ConfigService } from '@nestjs/config';
import { refreshCookieOptions } from './auth.service.js';

function config(values: Record<string, string>): ConfigService {
  return {
    get: <T>(key: string, fallback?: T): T | undefined =>
      (values[key] as unknown as T) ?? fallback,
  } as unknown as ConfigService;
}

describe('refresh cookie attributes', () => {
  it('uses SameSite=None; Secure in production so a cross-site refresh works', () => {
    const options = refreshCookieOptions(
      config({ NODE_ENV: 'production' }),
    );
    // The web app and the API are different sites under *.vercel.app. Lax would
    // drop the cookie on /auth/refresh, which logged the user out on every reload.
    expect(options.sameSite).toBe('none');
    expect(options.secure).toBe(true);
    expect(options.httpOnly).toBe(true);
    expect(options.path).toBe('/');
  });

  it('keeps Lax and no Secure for local http development', () => {
    const options = refreshCookieOptions(config({ NODE_ENV: 'development' }));
    expect(options.sameSite).toBe('lax');
    expect(options.secure).toBe(false);
  });

  it('never sends SameSite=None without Secure, which a browser would drop', () => {
    const options = refreshCookieOptions(
      config({ NODE_ENV: 'development', COOKIE_SAMESITE: 'none', COOKIE_SECURE: 'false' }),
    );
    expect(options.sameSite).toBe('none');
    expect(options.secure).toBe(true);
  });

  it('honours an explicit override in production', () => {
    const options = refreshCookieOptions(
      config({ NODE_ENV: 'production', COOKIE_SAMESITE: 'strict' }),
    );
    expect(options.sameSite).toBe('strict');
  });

  it('carries the expiry so the cookie and the token row end together', () => {
    const expires = new Date('2026-12-24T00:00:00.000Z');
    const options = refreshCookieOptions(config({ NODE_ENV: 'production' }), expires);
    expect(options.expires).toBe(expires);
  });
});
