import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resendOtpPlugin } from './server/resendOtp';

export default defineConfig(({ mode }) => {
  // Read unprefixed Resend secrets into this server-side config only; never expose them via import.meta.env.
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      resendOtpPlugin({
        apiKey: env.RESEND_API_KEY ?? '',
        fromEmail: env.RESEND_FROM_EMAIL ?? '',
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run\/router)\//.test(id)) return 'framework';
          },
        },
      },
    },
    server: { host: '127.0.0.1', strictPort: true },
    preview: { host: '127.0.0.1', strictPort: true },
  };
});
