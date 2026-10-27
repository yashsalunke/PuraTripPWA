# Mobile UI/UX To-Do List

## Phase 1: Navigation and screen space

### 1. Simplify the mobile trip header

Affected: `src/components/TripHeader.tsx`

- [x] Keep Back, Search, Notifications, and Menu visible.
- [x] Move Share and Analytics into the overflow menu on small screens.
- [x] Preserve enough width for long trip names.
- [x] Keep the title to one line with ellipsis.
- [x] Give every icon an accessible label.
- [x] Maintain minimum 44 x 44 px touch targets.

Acceptance criteria:

- Header controls do not wrap or overlap at 320 px width.
- Long trip names remain identifiable.

### 2. Improve trip section navigation

Affected: `src/components/trip/TripSectionNavigation.tsx`

- [x] Preserve the same labels at every breakpoint: Dashboard, Plan, Finances, Files, Updates, and Trip Info.
- [x] Automatically scroll the selected group and child tab into view.
- [x] Add subtle edge fades to indicate horizontal scrolling.
- [x] Show directional arrow controls when more sections are available off-screen.
- [x] Reduce navigation height after the user scrolls down.
- [x] Restore expanded navigation when returning to the top.
- [x] Preserve section selection through URL/query state.

Acceptance criteria:

- The selected section is always visible.
- Navigation does not occupy excessive vertical space.
- Labels never change between mobile and desktop.

### 3. Standardize fixed-element spacing

Affected: trip layout, finance progress, media controls, notifications, and toasts.

- [x] Create shared top-header and bottom-safe-area offsets.
- [x] Include `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- [x] Apply shared safe-area offsets to selection bars, progress panels, offline/install prompts, and download controls.
- [x] Verify normal browser and installed-PWA modes.

## Phase 2: Mobile forms and actions

### 4. Create a reusable mobile dialog layout

Affected: expense, payment, trip editing, filter, and other dialogs.

- [x] Use full-screen dialogs on extra-small screens.
- [x] Keep centered dialogs on tablets and desktop.
- [x] Add a sticky title bar with a Close action.
- [x] Make only the form content scrollable.
- [x] Add a sticky footer containing Cancel and Save.
- [x] Keep focused inputs visible above the mobile keyboard.
- [x] Show submission progress without losing entered form state.

### 5. Improve Add Expense

Affected: `src/components/AddExpenseDialog.tsx`

- [x] Group fields into Details, Payer, and Split sections.
- [x] Open a numeric keyboard for the amount.
- [x] Keep split totals visible while editing shares.
- [x] Add Select all and Clear controls for participants.
- [x] Make participant rows full-width and at least 44 px high.
- [x] Show invalid split totals before submission.
- [x] Preserve entered values when validation fails.

### 6. Improve Add Payment

Affected: `src/components/AddPaymentDialog.tsx`

- [x] Use the reusable mobile dialog layout.
- [x] Make sender, recipient, amount, and method easy to scan.
- [x] Exclude the selected sender from recipient choices.
- [x] Offer common payment-method suggestions while supporting custom entries.
- [x] Clearly identify settlement-prefilled payments.
- [x] Confirm settlement details before saving.

### 7. Add contextual primary actions

- [x] Finances: Add Expense.
- [x] Media: Upload Media.
- [x] Itinerary: Add Activity.
- [x] Chat: focus the message input.
- [x] Documents: Upload Document.
- [x] Hide or reposition the action while dialogs are open.
- [x] Ensure the action does not cover the final list item.

## Phase 3: Finances

### 8. Strengthen the finance hierarchy

Affected: `src/components/FinancesTab.tsx`

- [x] Remove the duplicate Money and Trip Finances heading treatment.
- [x] Show the signed-in user's balance first.
- [x] Make Settle Up the primary action while money is outstanding.
- [x] Show all group settlement suggestions after the personal summary.
- [x] Show current non-zero balances next.
- [x] Place expense and payment history afterward.
- [x] Preserve the all-settled empty state.

### 9. Simplify finance actions

- [x] Keep Add Expense and Add Payment visible.
- [x] Combine CSV and PDF into one Export menu.
- [x] Move expense and payment counts into their section headers.
- [x] Avoid using clickable chips as primary navigation.
- [x] Clearly differentiate expenses, payments, and settlements.

### 10. Make finance rows compact

- [x] Align amounts consistently at the top-right.
- [x] Limit descriptions to two lines.
- [x] Show payer and date as secondary information.
- [x] Highlight rows involving the signed-in user as You.
- [x] Keep edit and delete actions inside a clear overflow menu.
- [x] Preserve keyboard accessibility on desktop.
- [x] Continue showing per-person shares in expense details.

### 11. Move expense filters into a bottom sheet

- [x] Replace the expanded mobile filter panel with a Filter button.
- [x] Show the number of active filters on the button.
- [x] Open filters in a mobile bottom sheet.
- [x] Keep desktop filters inline.
- [x] Display applied filters as removable chips.
- [x] Provide Clear all and Apply actions.
- [x] Keep filtered count and total visible above results.

## Phase 4: Dashboard and content sections

### 12. Improve home trip cards

Affected: `src/pages/Home.tsx`

- [x] Show trip name, member count, and the user's balance first.
- [x] Show the user's balance once without repeating it in a second status panel.
- [x] Reduce decorative chips and repeated metadata.
- [x] Move Pin and Mark Settled into an overflow menu.
- [x] Keep the entire card available for opening the trip.
- [x] Show visible feedback after pinning or settling.
- [x] Use compact cards on narrow screens.

### 13. Improve the trip dashboard

Affected: `src/components/TripRecapTab.tsx`

- [x] Show urgent information first: next activity and settlement.
- [x] Reduce the number of chips shown simultaneously.
- [x] Convert quick links into compact action rows.
- [x] Avoid repeating information already shown in the trip header.
- [x] Keep primary cards above statistics.
- [x] Collapse lower-priority trip statistics on mobile.
- [x] Add an 'Add Expense' button

### 14. Simplify media controls

Affected: `src/components/MediaTab.tsx`

- [x] Keep Upload and Select as the primary controls.
- [x] Move advanced filters into a bottom sheet.
- [x] Move sorting and grouping into a bottom sheet.
- [x] Show the active filter count.
- [x] Preserve the two-column mobile media grid.
- [x] Keep the mobile selection bar within the safe area.
- [x] Prevent download progress from overlapping selection controls.
- [x] Keep long-press selection with visible feedback.

## Phase 5: Feedback, accessibility, and polish

### 15. Improve loading and empty states

- [x] Replace major centered spinners with skeleton cards.
- [x] Preserve layout dimensions while data loads.
- [x] Give every empty state one clear action.
- [x] Distinguish empty data from loading and connection errors.
- [x] Add Retry actions for recoverable failures.

### 16. Standardize mobile touch behavior

- [x] Use 44 x 44 px minimum touch targets.
- [x] Add pressed and selected states.
- [x] Avoid actions explained only through tooltips.
- [x] Add confirmations for destructive actions.
- [x] Prevent card navigation when an inner action is tapped.
- [x] Verify logical keyboard focus order.

### 17. Add mobile interaction polish

- [x] Preserve scroll position when opening and closing details.
- [x] Preserve selected filters when returning to a section.
- [x] Evaluate pull-to-refresh for appropriate lists.
- [x] Avoid horizontal scrolling outside intentional tab rows.
- [x] Respect reduced-motion settings.
- [x] Avoid animations that delay interaction.

## Validation checklist

- [x] Test at 320, 360, 390, 412, and 768 px widths.
- [x] Test portrait and landscape orientations.
- [x] Test browser and installed-PWA modes.
- [x] Test long trip and participant names.
- [x] Test large groups and long finance histories.
- [x] Test light and dark themes.
- [x] Test forms while the mobile keyboard is visible.
- [x] Test offline, loading, empty, and error states.
- [x] Test screen-reader labels and keyboard navigation.
- [x] Run lint, TypeScript, automated tests, and production/PWA builds.
- [x] Capture screenshots of the main mobile flows before deployment.

## Recommended implementation order

1. Header and navigation.
2. Shared mobile dialog and fixed-element foundations.
3. Finance hierarchy, actions, rows, and filters.
4. Home and trip dashboard cards.
5. Media toolbar and selection controls.
6. Loading states, accessibility, and interaction polish.
7. Full mobile regression validation.

## Privacy-flow device checks

The earlier checklist does not establish live verification of the new privacy flows. Check these on an authorised test account in the target release:

- [ ] Public Support, Privacy Policy, Terms and Privacy choices remain reachable on small screens before onboarding and after withdrawal.
- [ ] Existing-user adult/notice checks do not overlap release dialogs, account menus or fixed navigation.
- [ ] Long policy text, consent labels and Support answers are readable at increased text size.
- [ ] Optional choices start off and remain separate from browser notification permission.
- [ ] Phone discovery is visibly separate from OTP linking.
- [ ] Export download, expired-export recovery and the queued-deletion confirmation work on mobile and installed PWA.
- [ ] Sign-out/account switching preserve Auth persistence during updates and do not restore another account's queued uploads.
