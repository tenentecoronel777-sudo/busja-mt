import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:4173'
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2019',
    cssCodeSplit: true,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 300,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('leaflet')) return 'leaflet'
          if (id.includes('@tanstack')) return 'query'
          if (id.includes('qrcode')) return 'qrcode'
          if (id.includes('react-dom') || id.includes('react/') || id.includes('scheduler')) return 'react'
          return 'vendor'
        }
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: false
  }
})
