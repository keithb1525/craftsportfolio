import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    // Local dev: point /api at a deployed API (set VITE_API_PROXY) once it exists.
    proxy: process.env.VITE_API_PROXY
      ? { '/api': { target: process.env.VITE_API_PROXY, changeOrigin: true } }
      : undefined,
  },
  build: {
    // Hashed filenames under /assets/ are cached forever by CloudFront;
    // index.html is uploaded with no-cache by the deploy workflow.
    assetsDir: 'assets',
    sourcemap: false,
  },
})
