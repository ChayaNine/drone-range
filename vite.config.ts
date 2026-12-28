/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`         -> normal multi-file site in dist/ (relative paths: works from any sub-folder, e.g. GitHub Pages).
// `npm run build:single`  -> ONE self-contained dist-single/index.html you can email or open from disk.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    rollupOptions: mode === 'single' ? undefined : {
      output: {
        // Libraries change far less often than the game: separate files stay cached across deploys.
        manualChunks(id: string) {
          // Tiny helpers used everywhere must not land inside a big library chunk, or every page
          // that lazy-loads anything downloads that whole library.
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'react'
          if (id.includes('/node_modules/three/build/')) return 'three'
          if (id.includes('/node_modules/@react-three/')) return 'r3f'
          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|zustand|use-sync-external-store)\//.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 120000,
  },
}))
