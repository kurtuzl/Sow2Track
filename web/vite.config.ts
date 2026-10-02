/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // Component tests render into a real DOM (document/window), so this must
    // be jsdom, not Vitest's default Node environment.
    environment: 'jsdom',
    // Scoped to this project's own src/ so `vitest`/`npm test` can only ever
    // discover this package's own test files — never ../backend/test/*.test.js
    // (that suite uses node:test directly, is run via `npm test` from
    // backend/, and must never be touched by this config).
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
