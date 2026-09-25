import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@shared': path.resolve(import.meta.dirname, 'supabase/functions/_shared/core'),
    },
  },
  test: { environment: 'node', pool: 'threads', include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/_shared/**/*.test.ts'] },
})
