import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Listen on all interfaces so the dev server is reachable when it runs
    // inside the Docker container. Harmless when running on the host.
    host: true,

    // Forward /api/* to Django so the browser only ever talks to one origin.
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },

    watch: {
      // Docker bind mounts do not always deliver filesystem events, so fall
      // back to polling for hot reload inside the container.
      usePolling: process.env.VITE_USE_POLLING === 'true',
    },
  },
})