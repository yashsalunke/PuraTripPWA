# Extractable components

## Header
- Source: `src/components/Header.tsx`
- Category: layout
- Description: Sticky brand and account navigation for authenticated pages.
- Extractable props: `tripIdFilter` only; active state comes from the router.
- Hardcoded: PuraTrip logo/name, search, notification, admin, account icons.

## Footer
- Source: `src/components/Footer.tsx`
- Category: layout
- Description: Product/legal footer shown throughout the app.
- Extractable props: none.
- Hardcoded: legal links, YS DIGI ownership, current app version.

## ResponsiveFormDialog
- Source: `src/components/ResponsiveFormDialog.tsx`
- Category: basic
- Description: Responsive full-screen-on-mobile form dialog.
- Extractable props: `open`, `title`, `submitting`, `maxWidth`.
- Hardcoded: close icon, sticky title/actions layout, touch targets.

## TripCard
- Source: inline `renderTripCard` in `src/pages/Home.tsx`
- Category: basic
- Description: Trip summary with members, status, balance, spend, and menu.
- Extractable props: trip name, members, status, balance, spend, counts.
- Hardcoded: trip icon, balance color semantics, menu iconography.
