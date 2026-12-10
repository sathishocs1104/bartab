import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Same-origin proxy keeps the httpOnly device cookie working, also from phones on the LAN.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/manifest.webmanifest': { target: 'http://localhost:4100', changeOrigin: false },
      '/api': {
        target: 'http://localhost:4100',
        changeOrigin: false,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.host) proxyReq.setHeader('host', req.headers.host);
          });
        },
      },
      '/socket.io': {
        target: 'http://localhost:4100',
        ws: true,
        changeOrigin: false,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.host) proxyReq.setHeader('host', req.headers.host);
          });
          proxy.on('proxyReqWs', (proxyReq, req) => {
            if (req.headers.host) proxyReq.setHeader('host', req.headers.host);
          });
        },
      },
    },
  },
});
