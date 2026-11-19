# Routes

Router: React Router 7 in `src/App.tsx`. Global shell: theme/providers,
Suspense, route content, authenticated ad area, and `Footer`.

| URL | Page | Access |
| --- | --- | --- |
| `/` | `src/pages/Home.tsx` | Public landing or authenticated dashboard |
| `/login` | `src/pages/Login.tsx` | Public |
| `/invite/:tripId` | `src/pages/Invite.tsx` | Signed-out allowed, flag gated |
| `/support` | `src/pages/Support.tsx` | Public |
| `/privacy-policy` | `src/pages/PrivacyPolicy.tsx` | Public |
| `/privacy-choices` | `src/pages/PrivacyChoices.tsx` | Public |
| `/terms-of-service` | `src/pages/TermsOfService.tsx` | Public |
| `/profile` | `src/pages/Profile.tsx` | Authenticated |
| `/admin` | `src/pages/Admin.tsx` | Authenticated/admin checked in page |
| `/create-trip` | `src/pages/CreateTrip.tsx` | Authenticated, flag gated |
| `/trip/:tripId` | `src/pages/TripDetails.tsx` | Authenticated |
| `/trip/:tripId/analytics` | `src/pages/TripAnalytics.tsx` | Authenticated, flag gated |
| `*` | `src/pages/NotFound.tsx` | Public fallback |

```tsx
<Routes>
  <Route path="/login" element={<Login />} />
  <Route path="/invite/:tripId" element={<FeatureFlagGate flag="invites"><ProtectedRoute allowSignedOut><Invite /></ProtectedRoute></FeatureFlagGate>} />
  <Route path="/support" element={<Support />} />
  <Route path="/privacy-policy" element={<PrivacyPolicy />} />
  <Route path="/privacy-choices" element={<PrivacyChoices />} />
  <Route path="/terms-of-service" element={<TermsOfService />} />
  <Route path="/" element={<ProtectedRoute allowSignedOut><Home /></ProtectedRoute>} />
  <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
  <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
  <Route path="/create-trip" element={<FeatureFlagGate flag="createTrip"><ProtectedRoute><CreateTrip /></ProtectedRoute></FeatureFlagGate>} />
  <Route path="/trip/:tripId" element={<ProtectedRoute><TripDetails /></ProtectedRoute>} />
  <Route path="/trip/:tripId/analytics" element={<FeatureFlagGate flag="analytics"><ProtectedRoute><TripAnalytics /></ProtectedRoute></FeatureFlagGate>} />
  <Route path="*" element={<NotFound />} />
</Routes>
```
