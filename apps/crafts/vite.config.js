import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // Without a Cognito client ID the admin sign-in is compiled out entirely, and
  // /admin can only say "not configured". Refuse to produce that in CI (GitHub
  // Actions sets CI=true) so a broken admin page can't be deployed. Local
  // builds still work without it.
  if (command === 'build' && process.env.CI === 'true' && !env.VITE_COGNITO_CLIENT_ID) {
    throw new Error('VITE_COGNITO_CLIENT_ID is not set. Add it as a GitHub variable (from the Terraform output cognito_client_id).')
  }

  return {
    plugins: [vue()],
    server: {
      // Local dev: point /api at a deployed API (set VITE_API_PROXY) instead of the fake.
      proxy: env.VITE_API_PROXY
        ? { '/api': { target: env.VITE_API_PROXY, changeOrigin: true } }
        : undefined,
    },
    build: {
      // Hashed filenames under /assets/ are cached forever by CloudFront;
      // index.html is uploaded with no-cache by the deploy workflow.
      assetsDir: 'assets',
      sourcemap: false,
    },
  }
})
