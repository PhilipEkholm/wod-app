import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/, not from the root.
  base: './',
  plugins: [react()],
  // The OAuth client only accepts registered origins, so the port must not drift.
  server: { port: 5173, strictPort: true },
})
