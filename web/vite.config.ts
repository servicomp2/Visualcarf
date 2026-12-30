import { svelte } from '@sveltejs/vite-plugin-svelte'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// Dos interfaces: el IDE y el motor que ejecuta las aplicaciones generadas.
export default defineConfig(({ mode }) => {
  const cual = mode === 'motor' ? 'motor' : 'ide'
  return {
    plugins: [svelte()],
    root: mode === 'test' ? '.' : resolve(import.meta.dirname, cual),
    base: './',
    build: { outDir: resolve(import.meta.dirname, 'dist', cual), emptyOutDir: true, target: 'es2022' },
    test: { include: ['src/**/*.test.ts'] },
  }
})
