# Project Memory for PuraTrip PWA

## Project Summary
PuraTrip is a Progressive Web App for planning group trips, tracking shared expenses, sharing photos, and coordinating travel activities in one place.

## Core Goals
- Help groups organize trips collaboratively
- Make shared expenses and payments easy to track
- Centralize trip media and trip planning details
- Deliver a mobile-friendly, installable PWA experience

## Product Areas
- Authentication and user access
- Trip dashboard and trip creation
- Trip details pages with planners, finances, media, and participants
- Invite flow for onboarding trip members
- Support, privacy, and terms pages

## Main Tech Stack
- Frontend: React + TypeScript + Vite
- UI: Material UI
- Routing: React Router
- Backend/Data: Firebase Authentication and Firestore
- PWA: vite-plugin-pwa with manifest and service worker
- Deployment: Firebase hosting and Android TWA wrapper

## Project Structure
- src/App.tsx: root app component and route definitions
- src/main.tsx: app entry point
- src/components/: reusable UI components for tabs, dialogs, headers, notifications, and layout
- src/pages/: route-level screens such as Home, CreateTrip, TripDetails, Login, Invite, Support, PrivacyPolicy, TermsOfService
- src/contexts/: shared app context providers
- src/firebase/: Firebase configuration
- src/services/: upload and other domain services
- src/utils/: helper utilities for downloads, notifications, trip logic, SEO, and formatting
- public/: static assets, manifest, robots, sitemap, service worker files

## Important Implementation Notes
- The app uses Firebase Firestore real-time listeners for trip-related data.
- The app is built as a PWA, so manifest and service worker support are important.
- SEO metadata and social sharing tags are managed through the app and public HTML shell.
- The app is mobile-first and uses Material UI components extensively.

## Routing Overview
- /login
- /invite/:tripId
- /support
- /privacy-policy
- /terms-of-service
- /
- /create-trip
- /trip/:tripId

## File Conventions
- React components are written in TypeScript (.tsx)
- Utility helpers live under src/utils
- Page-level screens live under src/pages
- Reusable shared UI goes under src/components

## Build and Deploy Commands
- npm run build
- npm run deploy

## Notes for Future Agents
When working on this project, preserve the existing mobile-first UX, Firebase-driven data model, and PWA behavior. Prefer minimal, targeted changes and verify build health after modifications.
