import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const managedPreview = process.env.SITES_MANAGED_LINUX_CONTAINER === '1';

export default defineConfig({
  plugins: [react(), cloudflare({ viteEnvironment: { name: 'server' } })],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/recharts/')) return 'charts';
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) return 'react-vendor';
        },
      },
    },
  },
  server: {
    ...(managedPreview ? { host: '0.0.0.0', allowedHosts: ['terminal.local'] } : {}),
  },
});
