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
          
          // Page chunks - lazy load pages
          'page-login': ['./src/pages/Login.tsx'],
          'page-home': ['./src/pages/Home.tsx'],
          'page-create-trip': ['./src/pages/CreateTrip.tsx'],
          'page-trip-details': ['./src/pages/TripDetails.tsx'],
          'page-trip-analytics': ['./src/pages/TripAnalytics.tsx'],
          'page-invite': ['./src/pages/Invite.tsx'],
          'page-support': ['./src/pages/Support.tsx'],
          'page-policies': ['./src/pages/PrivacyPolicy.tsx', './src/pages/TermsOfService.tsx'],
          
          // Component chunks
          'components-tabs': ['./src/components/FinancesTab.tsx', './src/components/MediaTab.tsx', './src/components/ParticipantsTab.tsx', './src/components/PlannerTab.tsx'],
          'components-dialogs': ['./src/components/AddExpenseDialog.tsx', './src/components/AddPaymentDialog.tsx', './src/components/DeleteExpenseDialog.tsx', './src/components/DeletePaymentDialog.tsx', './src/components/EditTripNameDialog.tsx'],
          
          // Utils chunks
          'utils-download': ['./src/utils/download.ts', './src/utils/zipDownload.ts'],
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
