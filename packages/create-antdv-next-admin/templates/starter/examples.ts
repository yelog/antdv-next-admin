export const aboutRoutes = [] as const;
export const exampleRoutes = import.meta.env.DEV
  ? [
      {
        path: '/examples',
        name: 'DeveloperTools',
        redirect: '/examples/generator',
        component: () => import('@/components/Layout/AdminLayout.vue'),
        meta: { title: 'menu.examplesQuickStart', icon: 'CodeOutlined', requiresAuth: true },
        children: [
          {
            path: 'generator',
            name: 'ExamplesGenerator',
            component: () => import('@/views/examples/generator/index.vue'),
            meta: { title: 'menu.generatePage', icon: 'CodeOutlined', requiresAuth: true },
          },
        ],
      },
    ]
  : [];
