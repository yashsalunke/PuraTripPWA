# Project Overview

## Current implementation update — October 5, 2026

Finance duplicate-submit protection, maintained utility libraries, and clearer personal balance wording are included in the current working tree.

## Purpose

PuraTrip helps groups manage a trip from one shared workspace. It combines planning, expenses, payments, documents, media, live location sharing, chat, and notifications so every participant can stay aligned.

## Primary Users

- Trip organizer: creates trips, invites participants, edits trip details, and coordinates the group.
- Trip participant: joins trips, adds expenses/payments, uploads media/documents, chats, and views plans.

## Core Value

The project reduces scattered communication across chats, spreadsheets, cloud drives, and payment notes. A trip has one URL and one shared record of participants, spending, media, documents, messages, and itinerary content.

## Feature Map

| Area | What it does |
| --- | --- |
| Authentication | Google sign-in, phone OTP login for linked numbers, public home, protected app routes |
| Trip dashboard | Lists active trips for the signed-in user, newest first, with pinning and per-user settled grouping |
| Archived trips | Keeps closed trips available as collapsible read-only history |
| Trip Assistant | Provides dashboard answers from the currently loaded trip data and links to relevant sections |
| Operational health | Tracks recent Function events and errors in a server-maintained health summary |
| Create trip | Creates a trip and optionally adds members by email or linked phone number |
| Invite links | Lets signed-in users join a trip from `/invite/:tripId` |
| Finances | Adds, edits, deletes expenses and payments; calculates balances and settlement suggestions |
| Media | Uploads photos/videos, creates thumbnails, previews media in-app, downloads single or selected files |
| Documents | Uploads, previews, imports from Google Drive folders, downloads, and deletes trip documents/folders |
| Participants | Adds/removes members, lets a member leave a trip |
| Locations | Shares participant live locations inside a trip |
| Planner | Stores rich trip plan content on the trip document |
| Chat | Stores trip messages and polls in a subcollection |
| Timeline | Shows chronological trip activity with grouped media/document batches |
| Recap | Summarizes trip activity, media, documents, expenses, and payments |
| Analytics | Charts contribution, owed, owes, and expense totals |
| Release notes | Shows a once-per-release What's New popup |
| Notifications | Creates in-app notifications, push notifications, and optional email notifications |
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
- PWA: `vite-plugin-pwa`, service worker, web app manifest, Firestore offline cache.
- Email: Nodemailer through Cloud Functions using `RUNTIME_CONFIG`.
- Ads: Google AdSense metadata, `ads.txt`, and bottom banner components.
