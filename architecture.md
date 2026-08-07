# PuraTrip PWA Architecture

## 1. Project Overview
PuraTrip is a Progressive Web App (PWA) for planning group trips, tracking shared expenses, uploading media, and keeping travel coordination in one place. The app is designed for mobile-first use and supports authentication, real-time data sync, and offline-friendly PWA behavior.

## 2. Application Architecture

### High-level architecture
- Frontend: React + TypeScript + Vite
- UI library: Material UI (MUI)
- State and data: Firebase Firestore, Firebase Authentication
- Routing: React Router
- PWA support: vite-plugin-pwa
- Deployment: Firebase hosting and Android wrapped app via TWA/Android project

### App flow
1. User opens the app and lands on the authentication or home experience.
2. Authenticated users can:
   - view their trips dashboard
   - create a new trip
   - invite other members
   - manage trip expenses and payments
   - upload and view trip media
3. Trip details are loaded dynamically from Firestore.
4. Shared trip data is updated in real time for participants.
5. The app is served as a PWA and can be installed on supported devices.

## 3. Core Application Flow

### User journey
- Login / authentication
- Home dashboard shows active trips
- Create trip flow for new trip setup
- Trip details page for trip-specific actions
- Invite flow for bringing members into a trip
- Support, privacy, and terms pages for informational navigation

### Data flow
- Authentication state is managed by Firebase Auth.
- Trip and user records are stored in Firestore collections.
- UI components subscribe to Firestore data through real-time listeners.
- Updates are reflected immediately in the interface after data changes.

## 4. Folder and File Structure

```text
src/
  App.tsx                  # Root app component and route setup
  main.tsx                 # Application entry point
  index.css                # Global styles
  assets/                  # Static assets and images
  components/              # Reusable UI components
    AddExpenseDialog.tsx
    AddPaymentDialog.tsx
    AdSenseAd.tsx
    ChatTab.tsx
    DeleteExpenseDialog.tsx
    DeletePaymentDialog.tsx
    EditTripNameDialog.tsx
    FinancesTab.tsx
    Footer.tsx
    Header.tsx
    InstallPrompt.tsx
    MediaTab.tsx
    NotificationCenter.tsx
    NotificationService.tsx
    ParticipantsTab.tsx
    PaymentsSummary.tsx
    PlannerTab.tsx
    PrivacyConsent.tsx
    ProtectedRoute.tsx
    TripHeader.tsx
    TripPaymentsSummary.tsx
    UploadProgressPanel.tsx
  contexts/
    DataCacheContext.tsx   # Shared data caching context
  firebase/
    config.ts              # Firebase initialization and config
  pages/
    CreateTrip.tsx
    Home.tsx
    Invite.tsx
    Login.tsx
    PrivacyPolicy.tsx
    Support.tsx
    TermsOfService.tsx
    TripDetails.tsx
  services/
    UploadManager.ts       # Media upload orchestration
  utils/
    download.ts
    notificationManager.ts
    tripUtils.ts
    userDisplay.ts
    zipDownload.ts
    seo.ts                 # SEO and metadata utilities
public/
  manifest.json           # PWA manifest
  robots.txt              # Search engine crawl instructions
  sitemap.xml             # Sitemap for SEO
  firebase-messaging-sw.js
  index.html              # Base HTML shell
```

## 5. Tech Stack

### Frontend
- React 19
- TypeScript
- Vite
- Material UI
- React Router

### Backend / Data
- Firebase Authentication
- Firebase Firestore
- Firebase Hosting

### PWA / Mobile
- vite-plugin-pwa
- Web App Manifest
- Service Worker support
- Android TWA project under the shared android-tw/ folder

### Utility / Developer tooling
- ESLint
- TypeScript compiler
- npm scripts for build, preview, deploy

## 6. Key Design Principles
- Mobile-first user experience
- Modular component-based architecture
- Real-time data updates through Firebase listeners
- Clear separation of UI, routing, services, and utilities
- Progressive enhancement for installation and offline use

## 7. Notes for Future Scaling
- Consider introducing a more formal state management layer if the app grows beyond current complexity.
- Keep Firestore queries optimized as trip and media data scales.
- Continue improving SEO and PWA capabilities for better discovery and engagement.
