/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // GitHub Pages serves the game from /chronotechnia/ (set by the deploy workflow); local dev stays at /.
  base: process.env.PAGES_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  test: {
    // Engine tests run in Node; component tests opt into jsdom with a file comment.
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
