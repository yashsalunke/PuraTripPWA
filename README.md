# PuraTrip PWA

A Progressive Web App for trip management, built with React.js, TypeScript, Material-UI, and Firebase.

## Features

- Google Sign-In authentication
- Real-time trip management with Firestore
- Create and join trips via deep links
- PWA with offline support and installability
- Responsive Material Design UI

## Setup Instructions

1. **Clone or download the project**

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Firebase Configuration**
   - Go to the Firebase Console and create a project named "pura-trip-firebase"
   - Enable Authentication with Google Sign-In
   - Enable Firestore Database
   - Enable Storage (optional for photos)
   - Get your Firebase config from Project Settings > General > Your apps
   - Replace the placeholders in `src/firebase/config.ts` with your actual Firebase config values:
     ```typescript
     export const firebaseConfig = {
       apiKey: "YOUR_API_KEY",
       authDomain: "pura-trip-firebase.web.app",
       projectId: "pura-trip-firebase",
       storageBucket: "pura-trip-firebase.appspot.com",
       messagingSenderId: "YOUR_SENDER_ID",
       appId: "YOUR_APP_ID"
     };
     ```

4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open http://localhost:5173 in your browser.

5. **Build for production**
   ```bash
   npm run build
   ```

6. **Deploy to Firebase Hosting**
   - Install Firebase CLI: `npm install -g firebase-tools`
   - Login: `firebase login`
   - Initialize: `firebase init` (select Hosting, use dist as public directory)
   - Deploy: `firebase deploy`

## Project Structure

- `src/components/` - Reusable UI components
- `src/pages/` - Page components (Login, Home, CreateTrip, etc.)
- `src/firebase/` - Firebase configuration and services
- `public/` - Static assets and PWA manifest

## PWA Features

- Service Worker for caching and offline support
- Web App Manifest for installability
- Responsive design for mobile and desktop

**Note:** Add PWA icons (pwa-192x192.png, pwa-512x512.png) to the `public/` directory for proper installability.

## Deep Link Invitation

Users can join trips via URLs like: `https://pura-trip-firebase.web.app/invite/:tripId`

The app handles authentication and automatically adds the user to the trip.
