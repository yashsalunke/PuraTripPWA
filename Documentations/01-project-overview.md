# Project Overview

## Purpose

PuraTrip helps groups manage a trip from one shared workspace. It combines planning, expenses, payments, documents, media, live location sharing, chat, and notifications so every participant can stay aligned.

## Primary Users

- Trip organizer: creates trips, invites participants, edits trip details, and coordinates the group.
- Trip participant: joins trips, adds expenses/payments, uploads media/documents, chats, and views plans.
- Admin user: reviews platform data, sends announcement emails, and runs maintenance actions.

## Core Value

The project reduces scattered communication across chats, spreadsheets, cloud drives, and payment notes. A trip has one URL and one shared record of participants, spending, media, documents, messages, and itinerary content.

## Feature Map

| Area | What it does |
| --- | --- |
| Authentication | Google sign-in, phone OTP login for linked numbers, protected routes |
| Trip dashboard | Lists active trips for the signed-in user |
| Create trip | Creates a trip and optionally adds members by email or linked phone number |
| Invite links | Lets signed-in users join a trip from `/invite/:tripId` |
| Finances | Adds, edits, deletes expenses and payments; calculates balances and settlement suggestions |
| Media | Uploads photos/videos, creates thumbnails, previews media in-app, downloads single or selected files |
| Documents | Uploads, lists, and deletes trip documents |
| Participants | Adds/removes members, lets a member leave a trip |
| Locations | Shares participant live locations inside a trip |
| Planner | Stores rich trip plan content on the trip document |
| Chat | Stores trip messages in a subcollection |
| Notifications | Creates in-app notifications, push notifications, and optional email notifications |
| Admin | Shows users/trips data, sends email broadcasts, rebuilds outdated video thumbnails |
| PWA | Installable app shell with service worker and manifest |
| Monetization | Conservative bottom-of-content AdSense banners |

## Main User Journey

1. User signs in with Google.
2. User creates a trip and adds people by email or linked phone number.
3. User shares the invite link with others.
4. Participants add expenses, payments, media, documents, messages, locations, and planner updates.
5. Firestore realtime listeners update every member's view.
6. Cloud Functions maintain aggregate counts and send notifications.

## Technology Summary

- Frontend: React 19, TypeScript, Vite, React Router, Material UI.
- Backend: Firebase Authentication, Firestore, Storage, Cloud Messaging, Cloud Functions.
- PWA: `vite-plugin-pwa`, service worker, web app manifest.
- Email: Nodemailer through Cloud Functions using `RUNTIME_CONFIG`.
- Ads: Google AdSense metadata, `ads.txt`, and bottom banner components.

