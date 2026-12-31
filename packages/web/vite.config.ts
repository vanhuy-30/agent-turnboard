import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // The daemon's content policy allows files from itself only, so nothing may be inlined as data: URLs.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
})
