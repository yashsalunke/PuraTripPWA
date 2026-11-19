# Key page dependency trees

## `/` Home

Entry: `src/pages/Home.tsx`

- `src/pages/Home.tsx`
  - `src/components/Header.tsx`
    - `src/components/NotificationCenter.tsx`
    - `src/components/SiteSearchDialog.tsx`
    - `src/contexts/FeatureFlagContext.tsx`
  - `src/components/ResponsiveFormDialog.tsx`
  - `src/components/ItineraryAiChat.tsx`
  - `src/contexts/PrivacyContext.tsx`
  - `src/contexts/FeatureFlagContext.tsx`
  - `src/utils/adminPreview.ts`
  - `src/utils/tripUtils.ts`
  - `src/firebase/config.ts`

Render branches: signed-out marketing Home; authenticated loading, trips,
empty, archived, and settled dashboard states.

## `/login` Login

Entry: `src/pages/Login.tsx`

- `src/pages/Login.tsx`
  - `src/firebase/config.ts`
  - `src/utils/profile.ts`

Render states: Google popup sign-in, adult confirmation, linked-phone lookup,
OTP request/verification, loading, success, and error feedback.

## `/trip/:tripId` Trip workspace

Entry: `src/pages/TripDetails.tsx`

- `src/pages/TripDetails.tsx`
  - `src/components/Header.tsx`
  - `src/components/TripHeader.tsx`
  - `src/components/trip/TripSectionNavigation.tsx`
  - `src/components/ItineraryTab.tsx`
  - `src/components/ParticipantsTab.tsx`
  - `src/components/FinancesTab.tsx`
  - `src/components/ChatTab.tsx`
  - `src/components/DocumentsTab.tsx`
  - `src/components/MediaTab.tsx`
  - `src/components/LocationsTab.tsx`
  - `src/components/ChecklistTab.tsx`
  - `src/components/DecisionCenterTab.tsx`

## `/profile`

Entry: `src/pages/Profile.tsx`

- `src/pages/Profile.tsx`
  - `src/components/Header.tsx`
  - `src/components/ResponsiveFormDialog.tsx`
  - `src/contexts/PrivacyContext.tsx`
  - `src/contexts/FeatureFlagContext.tsx`

## `/create-trip`

Entry: `src/pages/CreateTrip.tsx`

- `src/pages/CreateTrip.tsx`
  - `src/components/Header.tsx`
  - `src/contexts/FeatureFlagContext.tsx`
  - `src/firebase/config.ts`
