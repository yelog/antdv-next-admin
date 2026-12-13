import type { Component } from 'vue';

interface BusinessModule {
  path: string;
  permission: string;
  messages: Record<string, Record<string, string>>;
  page: () => Promise<{ default: Component }>;
}

// Both entry points share the same manifest. The page itself stays lazy.
const modules = Object.values(
  import.meta.glob<BusinessModule>('../views/system/*/module.ts', {
    eager: true,
    import: 'default',
  }),
);

export const businessRoutes = modules.map(({ path, permission, page }) => ({
  path,
  name: 'business-' + path,
  component: page,
  meta: {
    title: 'business.' + path + '.title',
    requiresAuth: true,
    requiredPermissions: [permission],
    icon: 'TableOutlined',
  },
}));

export function businessMessages(locale: string): Record<string, Record<string, string>> {
  return Object.fromEntries(modules.map(({ path, messages }) => [path, messages[locale]]));
}
