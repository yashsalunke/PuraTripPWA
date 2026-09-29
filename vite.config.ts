import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'firebase-messaging-sw.ts',
      registerType: 'autoUpdate',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,json,webmanifest}'],
        globIgnores: ['**/heic2any-*.js', '**/app-version.json'],
      },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        id: '/',
        name: 'PuraTrip',
        short_name: 'PuraTrip',
        description: 'Trip management app',
        theme_color: '#1976d2',
        background_color: '#ffffff',
        display: 'standalone',
        display_override: ['standalone', 'browser'],
        scope: '/',
        start_url: '/',
        launch_handler: {
          client_mode: 'navigate-existing',
        },
        icons: [
          {
            src: 'ic_launcher.webp',
            sizes: '512x512',
            type: 'image/webp',
            purpose: 'any maskable'
          },
          {
            src: 'ic_launcher.webp',
            sizes: '192x192',
            type: 'image/webp'
          }
        ]
      }
    })
  ],
  build: {
    target: 'esnext',
    minify: 'terser',
    chunkSizeWarningLimit: 600,
    terserOptions: {
      compress: {
        drop_console: true,
      }
    },
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor chunks
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-mui': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
          'vendor-utils': ['react-toastify', 'jszip'],
          'vendor-firebase-core': ['firebase/app', 'firebase/auth'],
          'vendor-firestore': ['firebase/firestore'],
          'vendor-storage': ['firebase/storage'],
          'vendor-firebase-services': ['firebase/functions', 'firebase/messaging'],
          
          // Route and feature modules use dynamic imports. Let Rollup keep those
          // boundaries instead of merging them back into oversized manual chunks.
        }
      }
    }
  },
  server: {
    headers: {
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Connection': 'keep-alive',
      'Upgrade': 'none'
    },
    hmr: false,
    host: '127.0.0.1',
    port: 3000,
    strictPort: true
  }
})
