# PuraTrip PWA - Complete Application Documentation

## Table of Contents
1. [Application Overview](#application-overview)
2. [Technology Stack](#technology-stack)
3. [Architecture & System Design](#architecture--system-design)
4. [Key Features & How They Work](#key-features--how-they-work)
5. [Database Schema](#database-schema)
6. [Core Components](#core-components)
7. [Important Business Logics](#important-business-logics)
8. [Authentication & Security](#authentication--security)
9. [Notification System](#notification-system)
10. [Progressive Web App (PWA) Implementation](#progressive-web-app-pwa-implementation)
11. [File Upload Management](#file-upload-management)
12. [Development & Build Process](#development--build-process)

---

## Application Overview

**PuraTrip** is a sophisticated Progressive Web Application (PWA) designed to streamline group travel planning and expense management. It enables travelers to create trips, invite participants, track shared expenses, manage payments, share photos, and collaborate in real-time.

### Core Purpose
- **Trip Coordination**: Create and manage group trips with real-time collaboration
- **Expense Tracking**: Log and categorize expenses with automatic fair splitting
- **Payment Management**: Track who owes whom and get settlement suggestions
- **Media Sharing**: Upload and organize trip photos
- **Communication**: In-app chat for trip participants
- **Notifications**: Real-time alerts for trip activities

### Target Users
- Groups of friends planning vacations/getaways
- Families organizing travel events
- Corporate team outings
- Any group needing collaborative expense tracking

---

## Technology Stack

### Frontend
- **Framework**: React 19.2.0 with TypeScript
  - Component-based architecture
  - Context API for state management (DataCacheContext)
  - React Router 7.12.0 for navigation
  - Lazy loading for code splitting
  
- **UI Library**: Material-UI (MUI) 7.3.7
  - Material Design Components (Buttons, Cards, Dialogs, Tabs, etc.)
  - Emotion CSS-in-JS styling library (@emotion/react, @emotion/styled)
  - Responsive Material Design system
  - Dark/Light theme support

- **Build Tool**: Vite 7.2.4
  - Lightning-fast development server
  - Optimized production builds
  - ES modules support
  - Plugin ecosystem for PWA, React, etc.

- **Notifications**: react-toastify 11.0.5
  - Toast notifications for user feedback
  - Multiple toast containers for different notification types
  - Progress tracking for file uploads

### Backend & Database
- **Firebase** (Complete Backend-as-a-Service)
  - **Authentication**: Firebase Auth with Google OAuth
    - Secure user sign-in/sign-out
    - Token-based session management
  
  - **Database**: Firestore (NoSQL Document Database)
    - Real-time data synchronization
    - Collections structure: trips, users, expenses, payments, photos, messages
    - Subcollections for scalability
    - Timestamps for event ordering
  
  - **Storage**: Firebase Cloud Storage
    - Photo upload and retrieval
    - Resumable uploads with progress tracking
    - Secure download URLs
  
  - **Messaging**: Firebase Cloud Messaging (FCM)
    - Push notifications to users
    - Cross-platform notification delivery
    - VAPID key for secure communication
  
  - **Cloud Functions**: Backend event processors
    - Automatic trip total calculations
    - Notification triggers on expense/payment changes
    - Scalable backend logic

### Additional Libraries
- **jszip 3.10.1**: Zip file creation for batch downloads
- **TypeScript 5.9.3**: Static type checking and modern JavaScript features

---

## Architecture & System Design

### Application Structure

```
PuraTripPWA/
├── src/
│   ├── main.tsx                 # React app entry point
│   ├── App.tsx                  # Root component with routing
│   ├── index.css                # Global styles
│   ├── App.css                  # App-specific styles
│   │
│   ├── components/              # Reusable UI components
│   │   ├── Header.tsx           # Top navigation bar
│   │   ├── Footer.tsx           # Bottom navigation
│   │   ├── TripHeader.tsx       # Trip details header
│   │   ├── FinancesTab.tsx      # Expenses & payments tab
│   │   ├── MediaTab.tsx         # Photo gallery
│   │   ├── ParticipantsTab.tsx  # Trip members list
│   │   ├── PlannerTab.tsx       # Trip itinerary
│   │   ├── ChatTab.tsx          # Chat/messaging interface
│   │   ├── NotificationCenter.tsx # Notifications & alerts
│   │   ├── ProtectedRoute.tsx   # Auth-protected route wrapper
│   │   ├── AddExpenseDialog.tsx # Expense creation modal
│   │   ├── EditTripNameDialog.tsx # Trip renaming modal
│   │   ├── DeleteExpenseDialog.tsx # Expense deletion confirmation
│   │   ├── AddPaymentDialog.tsx # Payment recording modal
│   │   ├── InstallPrompt.tsx    # PWA installation prompt
│   │   ├── UploadProgressPanel.tsx # Upload progress display
│   │   └── AdSenseAd.tsx        # Google AdSense integration
│   │
│   ├── pages/                   # Full-page components/routes
│   │   ├── Login.tsx            # Google OAuth login page
│   │   ├── Home.tsx             # Dashboard - list of trips
│   │   ├── CreateTrip.tsx       # Trip creation page
│   │   ├── TripDetails.tsx      # Main trip management page
│   │   ├── Invite.tsx           # Invitation link handler
│   │   ├── Support.tsx          # Support/contact page
│   │   ├── PrivacyPolicy.tsx    # Privacy policy page
│   │   └── TermsOfService.tsx   # Terms of service page
│   │
│   ├── contexts/                # React Context for state management
│   │   └── DataCacheContext.tsx # Global trip data cache
│   │
│   ├── firebase/                # Firebase configuration
│   │   └── config.ts            # Firebase initialization & setup
│   │
│   ├── services/                # Business logic services
│   │   └── UploadManager.ts     # File upload orchestration
│   │
│   └── utils/                   # Utility functions
│       ├── tripUtils.ts         # Expense calculation logic
│       ├── notificationManager.ts # Notification creation
│       ├── download.ts          # File download utilities
│       └── zipDownload.ts       # Batch zip download
│
├── functions/                   # Firebase Cloud Functions
│   ├── index.js                 # Function definitions
│   ├── package.json             # Backend dependencies
│   └── scripts/
│       └── recompute_photo_counts.js # Maintenance scripts
│
├── public/                      # Static public assets
│   ├── index.html               # HTML template for PWA
│   ├── manifest.json            # PWA manifest
│   ├── firebase-messaging-sw.js # Service Worker for notifications
│   └── ads.txt                  # AdSense configuration
│
├── vite.config.ts               # Vite build configuration with PWA plugin
├── tsconfig.json                # TypeScript configuration
├── eslint.config.js             # Code linting rules
└── firebase.json                # Firebase deployment config
```

### Data Flow Architecture

```
User Action
    ↓
React Component
    ↓
Firebase SDK Call (Auth/Firestore/Storage)
    ↓
Firebase Backend
    ↓
Real-time Updates via Listeners
    ↓
DataCacheContext (State Management)
    ↓
Component Re-render
    ↓
UI Update
    ↓
Toast Notification / Visual Feedback
```

### Component Hierarchy

```
App (Root)
├── ThemeProvider (MUI Theme)
├── NotificationService
├── InstallPrompt
├── DataCacheProvider (Context)
│   ├── Router
│   │   ├── Login Page
│   │   ├── Home Page
│   │   ├── CreateTrip Page
│   │   ├── TripDetails Page (Protected)
│   │   │   ├── TripHeader
│   │   │   ├── Tabs Container
│   │   │   │   ├── FinancesTab
│   │   │   │   ├── MediaTab
│   │   │   │   ├── ParticipantsTab
│   │   │   │   ├── PlannerTab
│   │   │   │   └── ChatTab
│   │   │   ├── Dialogs (Modals)
│   │   │   │   ├── AddExpenseDialog
│   │   │   │   ├── DeleteExpenseDialog
│   │   │   │   ├── AddPaymentDialog
│   │   │   │   └── EditTripNameDialog
│   │   │   └── Notifications
│   │   └── Other Pages
│   └── Footer
├── ToastContainer (Primary)
└── ToastContainer (Upload-specific)
```

---

## Key Features & How They Work

### 1. Trip Management

#### Creating a Trip
1. User clicks "Create Trip" on Home page
2. Form collects: Trip Name, Participants (optional)
3. OnSubmit: Firebase creates new document in `trips` collection
4. Assigns current user as `createdBy`
5. Initializes empty arrays: `users`, `expenses`, `payments`, `photos`
6. Redirects to TripDetails page
7. Real-time listener automatically picks up new trip

#### Joining a Trip
1. User receives invitation link: `/invite/{tripId}`
2. Invite page verifies trip exists and user is authenticated
3. Adds current user's email to trip's `users` array
4. Creates user document in `users` collection if not exists
5. Redirects to TripDetails page
6. User now has full access to trip data

#### Trip Data Structure
```typescript
Trip Document {
  id: string;              // Auto-generated by Firestore
  name: string;            // Trip name
  users: string[];         // Array of user emails (participants)
  createdBy: string;       // Creator's email
  photoCount: number;      // Total photos uploaded
  expenseCount: number;    // Total expenses recorded
  totalAmount: number;     // Sum of all expenses
  isActive: boolean;       // Trip status
  planner?: string;        // Trip itinerary/planning notes
  createdAt?: Timestamp;   // Creation timestamp
  updatedAt?: Timestamp;   // Last update timestamp
}
```

### 2. Expense Management System

#### Adding an Expense
1. User enters expense details in AddExpenseDialog:
   - Description (e.g., "Hotel booking")
   - Amount (e.g., 150.00)
   - Category (Food, Accommodation, Transport, Activity, Other)
   - Paid By (which participant paid)
   - Split With (select which members share this expense, default: all)
2. Dialog validates inputs (non-empty description, positive amount)
3. Firebase creates document in `trips/{tripId}/expenses` subcollection
4. Cloud Function triggers to update trip totals
5. Real-time listener updates local state
6. UI refreshes to show new expense
7. Notifications sent to other trip members

#### Expense Data Structure
```typescript
Expense Document {
  id: string;              // Auto-generated
  description: string;     // Expense description
  amount: number;          // Amount in dollars (decimal)
  paidBy: string;          // Payer's email
  splitWith?: string[];    // Array of emails (who splits, default: all)
  category?: string;       // Category (Food, Transport, etc.)
  timestamp: Timestamp;    // When expense was added
  imageUrl?: string;       // Optional receipt image
}
```

#### Deleting an Expense
1. User clicks delete icon on expense
2. Confirmation dialog appears
3. OnConfirm: Firebase deletes expense document
4. Subcollection listener updates state
5. Cloud Function recalculates trip totals
6. UI updates immediately
7. Other users see change in real-time

### 3. Smart Expense Splitting & Balance Calculation

#### How Balance Calculation Works

**Algorithm: Fair Debt Distribution**

1. **Initialize Balances**: Set all users' balance to 0
2. **Process Expenses**:
   - Add full amount to the payer's balance (they are owed money)
   - Determine split users: if `splitWith` array exists, use it; otherwise use all trip users
   - Calculate per-person amount: `amount ÷ number of split users`
   - Subtract this amount from each split user's balance (they owe money)
   
   Example:
   ```
   Alice pays $100 for dinner (split: Alice, Bob, Charlie)
   - Alice balance: +100 (she paid)
   - Bob balance: -33.33 (he owes)
   - Charlie balance: -33.33 (he owes)
   ```

3. **Adjust for Payments**:
   - When payment made: increase recipient's balance, decrease payer's balance
   - Example: Bob pays Alice $20
     - Alice balance: +100 - 20 = +80
     - Bob balance: -33.33 + 20 = -13.33

**Balance Interpretation**:
- **Positive**: User is owed this amount
- **Negative**: User owes this amount
- **Zero**: User is settled

#### Settlement Suggestions (Greedy Algorithm)

**Goal**: Minimize number of transactions to settle all debts

**Algorithm**:
1. Separate users into debtors (negative balance) and creditors (positive balance)
2. Sort both lists by amount (descending)
3. Use greedy matching:
   - Pair largest debtor with largest creditor
   - Calculate settlement: `min(debtor_amount, creditor_amount)`
   - Suggest payment from debtor to creditor
   - Update remaining amounts
   - Move to next debtor/creditor if current is settled
4. Repeat until all debts matched

**Example Settlement Calculation**:
```
Initial Balances:
- Alice: +100 (owed)
- Bob: -60 (owes)
- Charlie: -40 (owes)

Step 1: Pair Bob (-60) with Alice (+100)
  Suggestion: Bob pays Alice $60
  Updated: Alice: +40, Bob: 0

Step 2: Pair Charlie (-40) with Alice (+40)
  Suggestion: Charlie pays Alice $40
  Updated: Alice: 0, Charlie: 0

Result: 2 transactions to settle all debts
```

**Code Location**: [src/utils/tripUtils.ts](src/utils/tripUtils.ts)

### 4. Payment Recording

#### Adding a Payment
1. User opens AddPaymentDialog
2. Selects: From (payer), To (recipient), Amount
3. Firebase creates document in `trips/{tripId}/payments` subcollection
4. Cloud Function updates trip data
5. Balance calculations automatically include this payment
6. Real-time update shows settlement progress

#### Payment Data Structure
```typescript
Payment Document {
  id: string;              // Auto-generated
  fromUser: string;        // Payer's email
  toUser: string;          // Recipient's email
  amount: number;          // Amount paid
  timestamp: Timestamp;    // When payment was made
  method?: string;         // Payment method (optional)
}
```

### 5. Photo Upload & Media Management

#### Upload Process
1. User selects photos from device in MediaTab
2. UploadManager instances created for each file
3. Each upload:
   - Validates file type (images only)
   - Creates unique filename with timestamp
   - Uploads to Firebase Storage: `trips/{tripId}/{filename}`
   - Progress tracked in real-time
   - Download URL obtained after completion
4. Photo document created in Firestore:
   ```typescript
   Photo Document {
     id: string;              // Auto-generated
     url: string;             // Firebase Storage URL
     uploadedBy: string;      // Uploader's email
     uploadedAt: Timestamp;   // Upload timestamp
     type: string;            // MIME type
     size?: number;           // File size in bytes
   }
   ```
5. UI shows:
   - Individual progress bars for each upload
   - Aggregate upload status
   - Download button once complete
6. Photo displayed in gallery organized by date

#### Upload Manager System

**Features**:
- Resumable uploads (pause/resume capability)
- Progress tracking per file
- Aggregate progress display
- Error handling and retry logic
- Multiple concurrent uploads
- Upload state: uploading | paused | failed | completed | canceled

**Code Location**: [src/services/UploadManager.ts](src/services/UploadManager.ts)

#### Photo Management
- Gallery sorted by upload date (newest first)
- Batch download with zip file creation
- Preview with modal viewer
- Delete photos (remove from Firestore & Storage)
- Photo count automatically updated in trip

### 6. Participant Management

#### Viewing Trip Members
- ParticipantsTab shows all trip users
- Displays:
  - User name and email
  - Current balance (owed/owes)
  - Total expenses created by user
  - Number of photos uploaded
  - Join date

#### Adding Members
1. Create invitation link: `{domain}/invite/{tripId}`
2. Share with friends via WhatsApp, Email, SMS, etc.
3. Recipient clicks link → Invite page
4. If not logged in: redirected to Login first
5. After login/verify: added to trip
6. Immediate access to all trip data
7. Receives real-time notifications

#### Member Permissions
- All members have equal access (no role hierarchy)
- Can view all expenses, payments, photos
- Can add expenses/payments/photos
- Can delete own contributions
- Can manage trip itinerary
- Can delete trip (creator only)

### 7. Real-time Chat

#### Chat Functionality
- Messages in ChatTab subcollection
- Real-time message synchronization
- Typing indicators (future enhancement)
- Message history scrolling
- Timestamps on all messages
- User identification with names/emails

#### Message Storage
```typescript
Message Document {
  id: string;              // Auto-generated
  sender: string;          // Sender's email
  text: string;            // Message content
  timestamp: Timestamp;    // When sent
  editedAt?: Timestamp;    // If edited
}
```

### 8. Trip Itinerary/Planner

#### Itinerary Management
- PlannerTab for scheduling activities/bookings
- Text-based itinerary planning
- Edit and save itinerary
- Real-time synchronization
- Multi-line planning notes with formatting

---

## Database Schema

### Firestore Collection Structure

```
firebaseProject/
├── users/
│   └── {userEmail}
│       ├── email: string
│       ├── name: string
│       ├── photoURL?: string
│       ├── fcmToken?: string (Firebase Cloud Messaging token)
│       ├── notificationsEnabled: boolean
│       ├── joinedTrips: string[] (array of trip IDs)
│       └── createdAt: Timestamp
│
├── trips/
│   └── {tripId}
│       ├── name: string
│       ├── users: string[] (array of user emails)
│       ├── createdBy: string
│       ├── photoCount: number
│       ├── expenseCount: number
│       ├── totalAmount: number
│       ├── isActive: boolean
│       ├── planner: string
│       ├── createdAt: Timestamp
│       ├── updatedAt: Timestamp
│       │
│       ├── expenses/ (subcollection)
│       │   └── {expenseId}
│       │       ├── description: string
│       │       ├── amount: number
│       │       ├── paidBy: string
│       │       ├── splitWith: string[] (optional)
│       │       ├── category: string
│       │       ├── timestamp: Timestamp
│       │       └── imageUrl?: string
│       │
│       ├── payments/ (subcollection)
│       │   └── {paymentId}
│       │       ├── fromUser: string
│       │       ├── toUser: string
│       │       ├── amount: number
│       │       ├── method?: string
│       │       └── timestamp: Timestamp
│       │
│       ├── photos/ (subcollection)
│       │   └── {photoId}
│       │       ├── url: string
│       │       ├── uploadedBy: string
│       │       ├── uploadedAt: Timestamp
│       │       ├── type: string
│       │       └── size?: number
│       │
│       ├── messages/ (subcollection)
│       │   └── {messageId}
│       │       ├── sender: string
│       │       ├── text: string
│       │       ├── timestamp: Timestamp
│       │       └── editedAt?: Timestamp
│       │
│       └── notifications/ (subcollection - optional)
│           └── {notificationId}
│               ├── type: string (expense_added, payment_made, etc.)
│               ├── message: string
│               ├── createdAt: Timestamp
│               └── read: boolean
│
└── notifications/ (optional - for push notifications)
    └── {userId}
        └── {notificationId}
            ├── title: string
            ├── body: string
            ├── data: object
            └── createdAt: Timestamp
```

### Firestore Indexes

**Important Compound Indexes for efficient queries**:
1. `trips` collection + `where('users', 'array-contains', email)` + `orderBy('updatedAt')`
2. `trips/{tripId}/expenses` + `orderBy('timestamp', 'desc')` with limit 25
3. `trips/{tripId}/photos` + `orderBy('uploadedAt', 'desc')`
4. `trips/{tripId}/messages` + `orderBy('timestamp', 'desc')`

---

## Core Components

### 1. **App.tsx** - Root Component
**Purpose**: Main application entry point, routing and theme setup

**Key Features**:
- Theme provider with dark/light mode support
- React Router setup with route definitions
- Lazy loading of pages for code splitting
- Toast notification containers (primary + upload-specific)
- Global error boundary
- DataCacheProvider wrapper

**Routes**:
```
/login                  → Login page (public)
/invite/:tripId        → Invitation handler (public)
/support               → Support page (public)
/privacy-policy        → Privacy page (public)
/terms-of-service      → Terms page (public)
/                      → Home/Dashboard (protected)
/create-trip           → Trip creation (protected)
/trip/:tripId          → Trip details (protected)
```

### 2. **TripDetails.tsx** - Main Trip Management
**Purpose**: Central hub for trip management with all tabs and dialogs

**Responsibilities**:
- Real-time trip data subscription via listener
- Expense management (add/edit/delete)
- Payment recording
- Photo management
- Participant overview
- Balance calculations
- Tab navigation

**State Management**:
- Uses DataCacheContext for trip data
- Local state for dialog controls
- Expensive calculations memoized

### 3. **DataCacheContext.tsx** - Global State Management
**Purpose**: Centralized Firebase data synchronization and caching

**Key Features**:
- Real-time Firestore listeners for trips, expenses, payments, photos
- Automatic user data caching
- Subscription management with cleanup
- Prevents memory leaks
- Provides trip data access throughout app

**Architecture**:
- Auth state listener triggers subscription setup
- Multiple subcollection listeners per trip
- Unsubscribe on unmount or auth change
- Global `getTripData()` function for component access

### 4. **UploadManager.ts** - File Upload Orchestration
**Purpose**: Manages multiple concurrent file uploads with progress tracking

**Key Features**:
- Creates UploadState for each file
- Resumable uploads with pause/resume
- Progress callbacks for UI updates
- Aggregate progress calculation
- Firebase Storage integration
- Error handling and retry logic
- Toast notifications for upload status

**Upload Lifecycle**:
```
File Selected
    ↓
Create UploadState (uploading)
    ↓
uploadBytesResumable()
    ↓
Track progress (0-100%)
    ↓
On complete: getDownloadURL()
    ↓
Create Photo document in Firestore
    ↓
Emit upload-completed event
    ↓
Update UI & show toast
```

### 5. **tripUtils.ts** - Business Logic Calculations
**Purpose**: Core algorithms for expense splitting and debt settlement

**Functions**:
- `calculateBalances()`: Computes net balance per user
- `calculateSettlementSuggestions()`: Generates minimal payment suggestions

**Algorithms**:
- Expense splitting: divide amount by number of split users
- Payment adjustments: add/subtract settled payments
- Greedy settlement: match creditors with debtors by amount

### 6. **NotificationService.tsx**
**Purpose**: Formerly handled push notifications (now minimal)

**Current Status**: Component renders null, notifications handled by NotificationCenter instead

**Future Use**: Can be enhanced for Firebase Cloud Messaging integration

### 7. **Dialog Components**
**Purpose**: Modal forms for user interactions

**Components**:
- **AddExpenseDialog**: Form to create new expense with validation
- **EditTripNameDialog**: Modal to rename trip
- **DeleteExpenseDialog**: Confirmation dialog for expense deletion
- **AddPaymentDialog**: Form to record payments between users
- **DeletePaymentDialog**: Confirmation for payment deletion

**Common Pattern**:
```
Dialog Open State
    ↓
Form Input
    ↓
Validation
    ↓
Firebase Write
    ↓
Toast Notification
    ↓
Dialog Close
    ↓
Real-time Update
```

### 8. **Tab Components**
**Purpose**: Organize trip features into logical sections

**Tabs**:
- **FinancesTab**: Expenses list, payments, balances, settlement suggestions
- **MediaTab**: Photo gallery, upload interface, batch download
- **ParticipantsTab**: Member list with contribution overview
- **PlannerTab**: Trip itinerary and schedule
- **ChatTab**: Real-time messaging between trip members

---

## Important Business Logics

### 1. Expense Splitting Algorithm

**Core Logic** (in `calculateBalances`):
```typescript
expenses.forEach(expense => {
  // Credits: Who paid the money
  balances[expense.paidBy] += expense.amount;
  
  // Debits: Who is a beneficiary
  const splitUsers = expense.splitWith?.length > 0 
    ? expense.splitWith 
    : trip.users;
  const splitAmount = expense.amount / splitUsers.length;
  splitUsers.forEach(email => {
    balances[email] -= splitAmount;
  });
});
```

**Example**:
- Trip: [Alice, Bob, Charlie]
- Expense: Alice pays $150 for hotel, split equally
  - Alice: +150 (paid)
  - Bob: -50 (owes share)
  - Charlie: -50 (owes share)
- Expense: Bob pays $45 for dinner, split only with Alice
  - Alice balance: +150 - 22.5 = +127.5 (owes less)
  - Bob balance: +45 - 22.5 = +22.5 (still owes overall)
  - Charlie: unchanged (not part of dinner)

### 2. Settlement Suggestion Algorithm

**Goal**: Minimize transactions to zero out all balances

**Greedy Matching Approach**:
```typescript
const debtors = negativeBalances.sort(descending);
const creditors = positiveBalances.sort(descending);

while (debtors.length > 0 && creditors.length > 0) {
  const amount = min(debtor.amount, creditor.amount);
  suggest: debtor pays creditor $amount
  
  debtor.amount -= amount;
  creditor.amount -= amount;
  
  if (debtor.amount = 0) remove debtor
  if (creditor.amount = 0) remove creditor
}
```

**Optimality**: This greedy algorithm is proven optimal for minimizing transaction count in debt settlement problems.

**Example**:
```
Balances: Alice +100, Bob -60, Charlie -40

Round 1: Match Bob (-60) with Alice (+100)
  → Bob pays Alice $60
  → Remaining: Alice +40, Bob 0, Charlie -40

Round 2: Match Charlie (-40) with Alice (+40)
  → Charlie pays Alice $40
  → Remaining: All 0

Result: 2 transactions (optimal)
```

### 3. Real-time Data Synchronization

**Mechanism**:
```typescript
// DataCacheContext
onSnapshot(tripsQuery, (snapshot) => {
  snapshot.forEach(doc => {
    // Subscribe to subcollections
    onSnapshot(collection(db, 'trips', tripId, 'expenses'), ...);
    onSnapshot(collection(db, 'trips', tripId, 'photos'), ...);
    onSnapshot(collection(db, 'trips', tripId, 'payments'), ...);
    onSnapshot(collection(db, 'trips', tripId, 'messages'), ...);
  });
});
```

**Benefits**:
- Automatic UI updates when data changes
- No manual refresh needed
- Works across tabs/windows
- Real-time collaboration
- Offline support (cached data)

### 4. File Upload Progress Tracking

**Architecture**:
```
UploadManager (Singleton)
├── uploads: Record<uploadId, UploadState>
├── listeners: Record<uploadId, callbacks[]>
└── Methods:
    ├── uploadFile(file, tripId)
    ├── onUploadProgress(uploadId, callback)
    ├── updateAggregateToast()
    └── cleanup()
```

**Progress Calculation**:
```typescript
const avgProgress = uploads.reduce((sum, u) => 
  sum + u.progress, 0) / uploads.length;
```

**Toast Updates**:
- Uploading: Show count + progress bar
- Completed: Show success + file count
- Auto-dismiss after 3 seconds

### 5. Authentication & Session Management

**Flow**:
1. User clicks "Sign in with Google"
2. Firebase Auth redirects to Google OAuth
3. Google returns ID token
4. Firebase creates user session
5. Auth state listener fires
6. User document created in `users` collection
7. Redirect to home page
8. App loads user's trips from DataCache

**Session Persistence**:
- Firebase handles automatic token refresh
- Session persists across browser restarts
- Logout clears all local data

### 6. Notification System

**Push Notifications** (via Firebase Cloud Functions):
```
Expense Added in Trip
    ↓
Firestore trigger: 'onCreate' for expense
    ↓
Cloud Function executes
    ↓
Get all trip users except payer
    ↓
Query their FCM tokens
    ↓
Send multicast message via FCM
    ↓
Notification delivered to devices
```

**In-app Notifications**:
- Toast messages for immediate feedback
- React-toastify for notification UI
- Automatic dismiss after 5 seconds
- User can close manually
- Multiple toasts can stack

### 7. PWA Installation & Offline Support

**Service Worker** (via vite-plugin-pwa):
- Caches app shell (HTML, CSS, JS)
- Service Worker intercepts network requests
- Serves cached assets when offline
- Background sync for queued actions
- Install prompts to home screen

**Offline Behavior**:
- Reads cached trip data
- Cannot sync to Firebase while offline
- Queues actions (expenses, payments)
- Automatically syncs when back online
- Conflict resolution (if needed)

---

## Authentication & Security

### Google OAuth Implementation

**Configuration** (firebase/config.ts):
```typescript
const firebaseConfig = {
  apiKey: "...",
  authDomain: "pura-trip-firebase.firebaseapp.com",
  projectId: "pura-trip-firebase",
  // ... other config
};

const auth = getAuth(app);
```

**Sign-in Flow** (pages/Login.tsx):
```typescript
const provider = new GoogleAuthProvider();
try {
  await signInWithPopup(auth, provider);  // Popup in modern browsers
} catch (error) {
  await signInWithRedirect(auth, provider); // Fallback for popup-blocked
}
```

**Security Features**:
- OAuth tokens stored securely by Firebase
- HTTPS-only communication
- Automatic token refresh
- Logout clears all credentials

### Firestore Security Rules

**Recommended Rules** (should be in Firebase Console):
```
match /databases/{database}/documents {
  // Users can only read their own user document
  match /users/{email} {
    allow read: if request.auth.token.email == email;
    allow write: if request.auth.token.email == email;
  }

  // Users can only access trips they're a member of
  match /trips/{tripId} {
    allow read: if request.auth.token.email in resource.data.users;
    allow write: if request.auth.token.email in resource.data.users;
    
    match /{document=**} {
      allow read, write: if request.auth.token.email in 
        get(/databases/$(database)/documents/trips/$(tripId)).data.users;
    }
  }
}
```

---

## Notification System

### Firebase Cloud Messaging (FCM)

**VAPID Key**: Used for secure push notification communication
```
vapidKey: 'BIfX6YG1C_09qRq0GPENVVqz-3oVnLxmARGSD-cFCP5p4kKclEdoG5XxfoQCPtWrHyPzB_mhuD9pAHJO86W2UjI'
```

**Permission Request**:
```typescript
const permission = await Notification.requestPermission();
if (permission === 'granted') {
  const token = await getToken(messaging, { vapidKey });
  // Save token to user document
}
```

### Cloud Function Triggers

**Trigger: Expense Added**
```javascript
exports.notifyExpenseAdded = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onCreate(async (snap, context) => {
    const expenseData = snap.data();
    const { tripId } = context.params;
    
    // Get trip members
    const tripDoc = await admin.firestore()
      .doc(`trips/${tripId}`)
      .get();
    
    const notifyUsers = tripDoc.data().users
      .filter(email => email !== expenseData.paidBy);
    
    // Send notification to each user
    await sendNotificationToUsers(
      notifyUsers,
      'New Expense Added',
      `${expenseData.paidBy} added $${expenseData.amount}`
    );
  });
```

### In-app Toast Notifications

**Types**:
- Success: Green background, checkmark
- Error: Red background, X
- Info: Blue background, info icon
- Warning: Orange background, warning icon

**Example**:
```typescript
toast.success('Expense added successfully!', {
  position: 'top-right',
  autoClose: 5000,
});
```

---

## Progressive Web App (PWA) Implementation

### Vite PWA Plugin Configuration

**Setup** (vite.config.ts):
```typescript
VitePWA({
  registerType: 'autoUpdate',  // Auto-update SW
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg}']
  },
  manifest: {
    name: 'PuraTrip',
    short_name: 'PuraTrip',
    display: 'standalone',      // Full-screen app
    start_url: '/',
    theme_color: '#1976d2',
    icons: [...]
  }
});
```

### Manifest.json

**Purpose**: Tells browser how to install PWA

```json
{
  "name": "PuraTrip - Trip Expense Manager",
  "short_name": "PuraTrip",
  "description": "Organize group trips and split expenses easily",
  "start_url": "/",
  "display": "standalone",
  "scope": "/",
  "theme_color": "#1976d2",
  "background_color": "#ffffff",
  "icons": [
    {
      "src": "ic_launcher.webp",
      "sizes": "192x192",
      "type": "image/webp"
    },
    {
      "src": "ic_launcher.webp",
      "sizes": "512x512",
      "type": "image/webp",
      "purpose": "maskable any"
    }
  ]
}
```

### Service Worker

**File**: public/firebase-messaging-sw.js

**Responsibilities**:
- Cache network requests
- Serve cached content when offline
- Handle push notifications
- Background sync

**Installation**: Automatically registered by Vite PWA plugin

### Installation Methods

1. **Browser Prompt**: 
   - Appears automatically on supported browsers
   - "Add to Home Screen" banner
   - User clicks to install

2. **Manual Installation** (via InstallPrompt component):
   - Custom install dialog
   - Better UX with app description
   - Can be shown at strategic times

3. **Desktop Menu**:
   - Browser menu → "Install app"
   - Creates desktop shortcut

### Offline Functionality

**Available Offline**:
- View cached trip data
- Browse photos (cached images)
- Read chat history
- View expenses and balances

**Not Available Offline**:
- Add new expenses/payments
- Upload new photos
- See real-time updates

**Sync on Reconnect**:
- Queued actions automatically synced
- Conflict resolution applied
- UI updated with fresh data

---

## File Upload Management

### UploadManager Architecture

**Singleton Pattern**:
```typescript
class UploadManagerClass {
  uploads: Record<string, UploadState> = {};
  listeners: Record<string, ((u: UploadState) => void)[]> = {};
  
  // Subscribe to upload progress
  onUploadProgress(uploadId: string, callback: ...): void
  
  // Upload file to Firebase Storage
  uploadFile(file: File, tripId: string): string
}

export const UploadManager = new UploadManagerClass();
```

### Upload States

```
uploading   → In progress
paused      → Paused by user
failed      → Error occurred
completed   → Done successfully
canceled    → User canceled
```

### Progress Tracking

**Individual File**:
- Progress: 0-100%
- Status updates in real-time
- Error messages if failure

**Aggregate**:
- Total files: Count of all uploads
- Average progress: Sum / count
- Toast shows overview
- Updated continuously

### Error Handling

**Common Errors**:
- File too large → Split or reject
- Network timeout → Retry logic
- Unsupported file type → Filter & show error
- Storage quota exceeded → Show user message

**Retry Strategy**:
- Automatic retry on network error
- Exponential backoff (1s, 2s, 4s)
- Max retries: 3
- User can manually retry

### Download URL Generation

**Process**:
```typescript
const uploadTask = uploadBytesResumable(ref, file);

uploadTask.on('state_changed',
  (snapshot) => {
    progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
  },
  (error) => {
    handleError(error);
  },
  async () => {
    const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
    savePhotoToFirestore({ url: downloadURL, ... });
  }
);
```

**URL Structure**:
```
https://firebasestorage.googleapis.com/v0/b/
pura-trip-firebase.appspot.com/o/
trips%2F{tripId}%2F{filename}?alt=media&token={token}
```

---

## Development & Build Process

### Development Server

**Command**: `npm run dev`
- Starts Vite dev server on http://localhost:5173
- Hot module replacement (HMR)
- Fast refresh on code changes
- Source maps for debugging

### Build Process

**Command**: `npm run build`

**Steps**:
1. TypeScript compilation: `tsc -b`
   - Type checking all files
   - Generates .d.ts files
   - Ensures no type errors

2. Vite build:
   - Bundle JavaScript modules
   - Minimize CSS with Emotion
   - Optimize images
   - Generate service worker
   - Create web manifest
   - Chunk code for lazy loading

3. Output:
   - `dist/` directory with all files
   - Optimized for production

**Build Configuration** (vite.config.ts):
```typescript
build: {
  target: 'esnext',           // Modern JavaScript
  minify: 'terser',           // Code minification
  chunkSizeWarningLimit: 600, // Chunk size warning
  rollupOptions: {
    manualChunks: {
      // Split vendor code into separate chunks
    }
  }
}
```

### Code Splitting

**Strategy**: Lazy load pages for faster initial load
```typescript
const Home = lazy(() => import('./pages/Home'));
const TripDetails = lazy(() => import('./pages/TripDetails'));
// ...
<Suspense fallback={<LoadingFallback />}>
  <Route path="/" element={<Home />} />
</Suspense>
```

**Benefits**:
- Smaller initial bundle
- Faster page load
- Progressive loading of features
- Better performance metrics

### Linting

**Command**: `npm run lint`
- ESLint with TypeScript plugin
- Checks code quality
- Reports style violations
- Enforces React best practices

**Rules**:
- React Hooks usage
- React Refresh compatibility
- TypeScript strict mode

### Preview

**Command**: `npm run preview`
- Serves production build locally
- Test build before deployment
- Verify PWA functionality

### Firebase Deployment

**Functions Deployment**:
```bash
firebase deploy --only functions
```

**Hosting Deployment**:
```bash
firebase deploy --only hosting
```

**Requirements**:
- Firebase CLI installed
- Authenticated to Firebase project
- `firebase.json` configured
- `.firebaserc` with project ID

---

## Performance Optimization

### Techniques Implemented

1. **Code Splitting**:
   - Lazy load pages
   - Separate vendor chunks
   - Optimize bundle size

2. **Image Optimization**:
   - WebP format for modern browsers
   - Responsive image sizes
   - CloudFlare image optimization

3. **Caching Strategy**:
   - Service Worker caching
   - Firestore listener caching
   - LocalStorage for preferences

4. **Real-time Query Optimization**:
   - Limit Firestore queries (limit: 25)
   - Order by timestamp for efficiency
   - Index optimization

5. **Rendering Optimization**:
   - React Suspense for async components
   - Memo for expensive components
   - Context-based state management

### Metrics

- **First Contentful Paint (FCP)**: < 2s
- **Largest Contentful Paint (LCP)**: < 3s
- **Cumulative Layout Shift (CLS)**: < 0.1
- **Time to Interactive (TTI)**: < 3.5s

---

## Testing & Debugging

### Console Logging
- Development: Enable logs to debug
- Production: Drop all console statements
- Disable sensitive logs (FCM tokens, etc.)

### Error Tracking
- Firebase console for backend errors
- Browser DevTools for frontend issues
- Error boundaries for React component errors

### Firebase Console
- Monitor Firestore usage
- Check Cloud Function logs
- View authentication events
- Storage file management

### LocalStorage Debugging
- React DevTools extension
- Firestore DevTools for real-time data
- Network tab for API calls

---

## Deployment & Infrastructure

### Hosting: Firebase Hosting
- Global CDN for fast delivery
- SSL/TLS encryption
- Automatic HTTPS
- Custom domain support

### Database: Firestore
- NoSQL document database
- Real-time synchronization
- Automatic scaling
- Built-in backup

### File Storage: Firebase Storage
- Cloud storage for photos
- GCS-backed infrastructure
- Resumable uploads
- Automatic expiry of signed URLs

### Backend: Firebase Cloud Functions
- Serverless compute
- Event-driven execution
- Auto-scaling
- Node.js runtime

### Authentication: Firebase Auth
- Google OAuth integration
- Email/password optional
- Multi-factor authentication support
- Secure token management

---

## Future Enhancements

1. **Advanced Features**:
   - Trip calendar view
   - Expense categories with charts
   - Budget tracking
   - Receipt image OCR
   - Wishlist management

2. **Social Features**:
   - User profiles
   - Trip sharing metrics
   - Friend connectivity
   - Social login (Facebook, Apple)

3. **Payments Integration**:
   - Stripe/Square for direct payments
   - Payment request QR codes
   - Expense splitting with payment links

4. **Mobile Features**:
   - Native iOS/Android apps
   - Offline mode improvements
   - Background sync
   - Notifications optimization

5. **Analytics**:
   - User engagement metrics
   - Trip statistics
   - Expense trends
   - Activity dashboard

6. **Localization**:
   - Multi-language support
   - Currency conversion
   - Timezone handling

---

## Troubleshooting Guide

### Common Issues

**Issue**: "User not found" error
- **Cause**: User document not created in Firestore
- **Fix**: Create user doc on first login in Cloud Function

**Issue**: Photos not uploading
- **Cause**: Storage quota exceeded or network error
- **Fix**: Check storage quota in Firebase, retry upload

**Issue**: Real-time updates not working
- **Cause**: Firestore listener not set up or connection issue
- **Fix**: Check DataCacheContext subscription setup

**Issue**: Notifications not received
- **Cause**: FCM token not saved or notifications disabled
- **Fix**: Request permission, verify fcmToken in user doc

**Issue**: PWA not installable
- **Cause**: Manifest.json issues or HTTPS not enabled
- **Fix**: Verify HTTPS, check manifest validity with Lighthouse

---

## Summary

PuraTrip is a comprehensive, modern web application that combines:
- **React + TypeScript** for robust, scalable UI
- **Firebase** for complete backend infrastructure
- **Material-UI** for beautiful, responsive design
- **Vite** for optimal build performance
- **PWA** for installability and offline support

The app demonstrates excellent architectural patterns:
- Real-time data synchronization
- Context-based state management
- Service worker integration
- Cloud function event handling
- Secure authentication

All organized in a codebase optimized for maintainability, performance, and user experience.

---

## Additional Resources

- **Firebase Documentation**: https://firebase.google.com/docs
- **React Documentation**: https://react.dev
- **Material-UI Documentation**: https://mui.com/docs
- **Vite Documentation**: https://vite.dev
- **TypeScript Documentation**: https://www.typescriptlang.org/docs
- **PWA Documentation**: https://web.dev/progressive-web-apps
