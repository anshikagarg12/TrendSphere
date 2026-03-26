import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // This tells Vite: "Any request starting with /api should be secretly forwarded to port 3000 inside the Codespace"
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      }
    }
  }
})