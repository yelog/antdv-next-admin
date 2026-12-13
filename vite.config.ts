import { AntdvNextResolver } from '@antdv-next/auto-import-resolver';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import Components from 'unplugin-vue-components/vite';
import { defineConfig, loadEnv } from 'vite';
import { mockDevServerPlugin } from 'vite-plugin-mock-dev-server';

import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'DEV_API_PROXY_TARGET']);
  const devServer = command === 'serve' && !isPreview;
  const demo = mode !== 'starter' && env.VITE_DEMO_MODE === 'true';
  const useMock = devServer && !demo && env.VITE_USE_MOCK === 'true';
  const target = devServer && !demo && !useMock && env.DEV_API_PROXY_TARGET?.trim();

  return {
    base: '/',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      vue(),
      Components({
        dts: false,
        resolvers: [AntdvNextResolver()],
      }),
      tailwindcss(),
      useMock &&
        mockDevServerPlugin({
          prefix: '/api',
          log: 'error',
        }),
    ],
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: ['legacy-js-api'],
        },
        sass: {
          silenceDeprecations: ['legacy-js-api'],
        },
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 3000,
      open: false,
      proxy: target ? { '/api': { target, changeOrigin: true } } : undefined,
    },
    build: {
      target: 'es2020',
      outDir: mode === 'starter' ? 'dist-starter' : 'dist',
      assetsDir: 'assets',
      sourcemap: false,
      chunkSizeWarningLimit: 1500,
    },
  };
});
