import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Same-origin proxy keeps the httpOnly device cookie working, also from phones on the LAN.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4100',
      '/socket.io': { target: 'http://localhost:4100', ws: true },
    },
  },
});
