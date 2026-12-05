import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.SERVER_PROXY_TARGET || 'http://127.0.0.1:3200';
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-antd': ['antd'],
            'vendor-lucide': ['lucide-react'],
          },
        },
      },
    },
    server: {
      port: 5200,
      strictPort: true,
      host: true,
      proxy: {
        '/upstream-docs': { target, changeOrigin: false },
        '/api/v1': { target, changeOrigin: false },
        '/kg': { target, changeOrigin: false },
        '/kg-lite': { target, changeOrigin: false },
        '/wy': { target, changeOrigin: false },
        '/qq': { target, changeOrigin: false },
        '/proxy': { target, changeOrigin: false },
      },
    },
  };
});
