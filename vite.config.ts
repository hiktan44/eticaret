import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_TEXT_MODEL': JSON.stringify(env.GEMINI_TEXT_MODEL || ''),
        'process.env.GEMINI_COMPLEX_TEXT_MODEL': JSON.stringify(env.GEMINI_COMPLEX_TEXT_MODEL || ''),
        'process.env.GEMINI_FAST_TEXT_MODEL': JSON.stringify(env.GEMINI_FAST_TEXT_MODEL || ''),
        'process.env.GEMINI_IMAGE_MODEL': JSON.stringify(env.GEMINI_IMAGE_MODEL || ''),
        'process.env.GEMINI_PRO_IMAGE_MODEL': JSON.stringify(env.GEMINI_PRO_IMAGE_MODEL || ''),
        'process.env.GEMINI_IMAGE_EDIT_MODEL': JSON.stringify(env.GEMINI_IMAGE_EDIT_MODEL || '')
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
