import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: { proxy: { '/api/v1': process.env.SERVER_PROXY_TARGET || 'http://127.0.0.1:3000' } },
});
