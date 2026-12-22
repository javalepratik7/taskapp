import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // During development, any request starting with /api is forwarded to the
    // Express backend. This is why the React code can use relative URLs.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
