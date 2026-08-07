# PuraTrip PWA

**PuraTrip** is a comprehensive Progressive Web App designed to make group travel planning and expense management effortless. Whether you're organizing a weekend getaway with friends or a family vacation, PuraTrip helps you coordinate every aspect of your trip from start to finish.

## ✨ Key Features

### 🗺️ **Trip Planning & Coordination**
- **Create & Join Trips**: Start new trips or join existing ones via shareable invitation links
- **Real-time Collaboration**: All trip members can contribute simultaneously with live updates
- **Trip Timeline**: Plan your itinerary with a built-in planner for schedules and activities

### 💰 **Smart Expense Management**
- **Expense Tracking**: Log expenses with categories, amounts, and descriptions
- **Automatic Splitting**: Fairly split costs among trip participants
- **Payment Tracking**: Record and track who owes what to whom
- **Settlement Summary**: Clear overview of all debts and payments within the group

### 📸 **Media Sharing**
- **Photo Uploads**: Share trip memories with integrated photo galleries
- **Real-time Updates**: Instant notifications when new photos are added

### 👥 **Participant Management**
- **User Invitations**: Invite friends and family via deep links
- **Access Control**: Secure trip access with Google authentication
- **Member Overview**: See all trip participants and their contributions

### 🔔 **Smart Notifications**
- **Real-time Alerts**: Get notified about new expenses, payments, photos, and trip updates
- **Customizable Preferences**: Control which notifications you receive
- **Push Notifications**: Stay updated even when the app isn't open

### 📱 **Progressive Web App**
- **Installable**: Add to your home screen for native app experience
- **Offline Support**: Access trip data even without internet connection
- **Responsive Design**: Works perfectly on mobile, tablet, and desktop
- **Fast & Reliable**: Built with modern web technologies for optimal performance

## 🛠️ Technology Stack

- **Frontend**: React.js with TypeScript
- **UI Framework**: Material-UI (MUI) for beautiful, responsive design
- **Backend**: Firebase (Authentication, Firestore, Storage, Cloud Functions)
- **Build Tool**: Vite for fast development and optimized builds
- **PWA**: Service Worker for offline functionality and installability

## 🚀 Getting Started

PuraTrip is built with modern web technologies and can be installed as a Progressive Web App on any device with a modern browser.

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

## Google AdSense Integration

The app includes Google AdSense integration for monetization. To enable ads:

### 1. Sign Up for AdSense

1. Go to [adsense.google.com](https://adsense.google.com) and sign up
2. Verify your website/domain (use your Firebase Hosting domain)
3. Get approved for AdSense

### 2. Get Your Publisher ID

After approval, go to AdSense > My Ads > Get Code. Your publisher ID looks like `ca-pub-XXXXXXXXXXXXXXXX`.

### 3. Create Ad Units

1. In AdSense, go to Ads > By ad unit
2. Create display ads (responsive or fixed size)
3. Note the ad slot IDs for each ad unit

### 4. Update Configuration

The publisher ID has been set to `ca-pub-2841460454128299` and ad slot IDs have been configured:
- **Home page ad**: Slot ID `9359230599`
- **Trip Details page ad**: Slot ID `7168181521`

**ads.txt file**: Added to `public/ads.txt` for AdSense verification and compliance.

Your AdSense integration is now complete! 🎉

### 5. Ad Placement Guidelines

- Ads are placed on the Home page and Trip Details page
- Follow AdSense policies for ad placement
- Test thoroughly before going live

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

## Push Notifications Setup

The app includes comprehensive push notifications for trip activities. To enable notifications:

### 1. Generate VAPID Keys

Run this command in your terminal to generate VAPID keys:
```bash
npx web-push generate-vapid-keys
```

This will output:
- Public Key (VAPID)
- Private Key

### 2. Configure Firebase Cloud Messaging

1. Go to Firebase Console > Project Settings > Cloud Messaging
2. Under "Web Push certificates", click "Generate key pair"
3. Copy the generated key and use it as your VAPID key

### 3. Update Configuration

Replace the placeholder VAPID key in `src/firebase/config.ts`:
```typescript
const token = await getToken(messaging, {
  vapidKey: 'YOUR_ACTUAL_VAPID_PUBLIC_KEY_HERE'
});
```

### 4. Deploy Cloud Functions

The notifications are powered by Firebase Cloud Functions. Deploy them:

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

### 5. Notification Types

The app sends notifications for:

- ✅ **New expense added** - When someone adds an expense to a trip you're in
- ✅ **Expense updated** - When an expense is modified
- ✅ **New photo added** - When photos are uploaded to a trip
- ✅ **User joined trip** - When someone new joins a trip you're in
- ✅ **Added to trip** - When you're added to a new trip
- ✅ **Trip name changed** - When a trip's name is updated
- ✅ **Trip plan updated** - When the trip planner content changes
- ✅ **Debt settled** - When someone pays you back

### 6. User Preferences

Users can control notifications through their browser settings. The app automatically requests permission on first login and stores FCM tokens for each user.

## Email Notification Setup

Cloud Functions can also email users whenever an in-app notification is created. Configure SMTP credentials in the `RUNTIME_CONFIG` Secret Manager secret before deploying functions.

If you already have legacy runtime config values, migrate them with:

```bash
firebase functions:config:export
```

For a fresh setup, create the secret manually:

```bash
firebase functions:secrets:set RUNTIME_CONFIG
```

Use this JSON shape for the secret value:

```json
{
  "smtp": {
    "host": "smtp.example.com",
    "port": "587",
    "user": "your-smtp-user",
    "pass": "your-smtp-password",
    "from": "PuraTrip <notifications@example.com>"
  },
  "app": {
    //"base_url": "https://pura-trip-firebase.web.app"
    "base_url": "https://puratrip.web.app"
  }
}
```

Then deploy:

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

You can use any SMTP provider, including Gmail app passwords, SendGrid SMTP, Mailgun SMTP, or Postmark SMTP. If SMTP is not configured, the email function logs a warning and skips sending mail.

## Deep Link Invitation

Users can join trips via URLs like: `https://puratrip.web.app/invite/:tripId`

The app handles authentication and automatically adds the user to the trip.
