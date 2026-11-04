import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: { __STATIC_DEMO__: JSON.stringify(process.env.JOINTLY_STATIC_PREVIEW === '1') },
  server: { port: 5173, strictPort: true, proxy: { '/api': process.env.JOINTLY_API_URL || 'http://127.0.0.1:4242' } }
});
