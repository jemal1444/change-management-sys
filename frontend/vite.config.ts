import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const disableHmr = process.env.DISABLE_HMR === 'true';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    ...(disableHmr ? { hmr: false, ws: false as const } : {}),
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/actuator': 'http://127.0.0.1:3000',
    },
  },
});
