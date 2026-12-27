import type { LocationQuery, RouteLocationNormalized, RouteRecordRaw } from 'vue-router';

import { createRouterMatcher, START_LOCATION } from 'vue-router';

import { asyncRoutes, basicRoutes } from './routes';

let pageMatcher: ReturnType<typeof createRouterMatcher>;

// Match the declared pages without registering unfiltered routes in the active router.
export function isProtectedPage(path: string): boolean {
  pageMatcher ??= createRouterMatcher([...basicRoutes, ...asyncRoutes] as RouteRecordRaw[], {});
  const { matched, meta, name } = pageMatcher.resolve({ path }, START_LOCATION);
  return matched.length > 0 && meta.requiresAuth !== false && name !== 'Redirect';
}

export function resolveLoginRedirect(redirect: LocationQuery['redirect'] | undefined): string {
  if (typeof redirect !== 'string') return '/';

  // Only accept an internal page, leaving its original query and fragment intact.
  const [path] = redirect.split(/[?#]/, 1);
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return '/';
  return isProtectedPage(path) ? redirect : '/';
}

export function shouldRecoverDynamicRoute(
  routeName: RouteLocationNormalized['name'],
  hasToken: boolean,
  routesGenerated: boolean,
) {
  return routeName === 'NotFoundCatchAll' && hasToken && !routesGenerated;
}

export function shouldUseAdminNotFoundLayout(hasToken: boolean) {
  return hasToken;
}
