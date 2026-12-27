import { describe, expect, it } from 'vitest';

import {
  isProtectedPage,
  resolveLoginRedirect,
  shouldRecoverDynamicRoute,
  shouldUseAdminNotFoundLayout,
} from '@/router/routeRecovery';

describe('guest page recognition', () => {
  it.each([
    '/organization/user',
    '/system/log/',
    '/examples/quick-start',
    '/examples/generator',
    '/examples/exception/404',
    '/profile',
  ])('recognizes %s before permission routes are registered', (path) => {
    expect(isProtectedPage(path)).toBe(true);
  });

  it.each(['/login', '/403', '/404', '/500', '/unknown', '/examples/no-such-page'])(
    'does not require login for %s',
    (path) => {
      expect(isProtectedPage(path)).toBe(false);
    },
  );
});

describe('post-login destination', () => {
  it('preserves encoded values, repeated keys and the hash for internal pages', () => {
    const target = '/examples/generator?tag=a&tag=b&filter=a%26b%2Bc#fields';
    expect(resolveLoginRedirect(target)).toBe(target);
    expect(resolveLoginRedirect('/dashboard?tab=latest')).toBe('/dashboard?tab=latest');
  });

  it('falls back to the home route for missing or ambiguous values', () => {
    expect(resolveLoginRedirect(undefined)).toBe('/');
    expect(resolveLoginRedirect(null)).toBe('/');
    expect(resolveLoginRedirect(['/profile', '/dashboard'])).toBe('/');
  });

  it.each([
    '',
    'profile',
    'https://example.org/profile',
    '//example.org/profile',
    '/\\example.org/profile',
    '/login?redirect=/profile',
    '/redirect/login',
    '/redirect//example.org',
    '/examples/no-such-page',
  ])('rejects a redirect to "%s"', (redirect) => {
    expect(resolveLoginRedirect(redirect)).toBe('/');
  });
});

describe('not found route recovery', () => {
  it('retries a catch-all match after login before dynamic routes are generated', () => {
    expect(shouldRecoverDynamicRoute('NotFoundCatchAll', true, false)).toBe(true);
  });

  it('does not retry a confirmed unknown route after dynamic routes are generated', () => {
    expect(shouldRecoverDynamicRoute('NotFoundCatchAll', true, true)).toBe(false);
  });

  it('does not treat public unknown URLs as protected routes', () => {
    expect(shouldRecoverDynamicRoute('NotFoundCatchAll', false, false)).toBe(false);
  });

  it('does not retry an ordinary matched route', () => {
    expect(shouldRecoverDynamicRoute('Dashboard', true, false)).toBe(false);
  });

  it('uses the admin layout for authenticated users', () => {
    expect(shouldUseAdminNotFoundLayout(true)).toBe(true);
  });

  it('uses the fullscreen layout for unauthenticated users', () => {
    expect(shouldUseAdminNotFoundLayout(false)).toBe(false);
  });
});
