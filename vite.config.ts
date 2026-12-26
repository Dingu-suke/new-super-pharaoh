import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { bakeCardPage } from './tools/bake-card.ts'

export default defineConfig({
  plugins: [bakeCardPage(), react(), cloudflare()],
  build: { chunkSizeWarningLimit: 2000 },
})
