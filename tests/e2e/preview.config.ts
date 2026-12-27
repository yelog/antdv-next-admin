import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    {
      name: 'e2e-static-assets',
      configurePreviewServer(server) {
        // All workers share one loopback server. Avoid compressing every chunk on every visit.
        server.middlewares.use('/assets', (req, res, next) => {
          req.headers['accept-encoding'] = 'identity';
          // Only hashed build assets are immutable. Each test gets a fresh browser context.
          res.setHeader('Cache-Control', 'private, max-age=3600, immutable');
          next();
        });
      },
    },
  ],
});
