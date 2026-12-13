import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        world: resolve(import.meta.dirname, 'world/index.html'),
        quest: resolve(import.meta.dirname, 'quest/index.html'),
      },
    },
  },
})
