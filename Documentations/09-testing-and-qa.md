# Testing and QA

## Current implementation update — October 5, 2026

Include rapid double-click finance checks, CSV/PDF export checks, phone validation, sanitized rich text, and route metadata. Local checks do not replace deployed Firebase or browser/device validation.

## Automated Checks

Run before release:

```powershell
npm.cmd run build
```

Optional function syntax check:

```powershell
node --check functions\index.js
```

If linting is in use:

```powershell
npm.cmd run lint
```

## Manual QA Matrix

| Area | Test |
| --- | --- |
| Login | Google sign-in works |
| Phone login | Linked phone can receive OTP and sign in |
| Profile | Name, photo, and verified phone save correctly |
| Dashboard | Only active trips for current user appear |
| Dashboard sorting | Newest created trips appear first |
| Dashboard pinning | Pinned trips remain above unpinned trips for that user |
| Dashboard settled grouping | User-balanced trips with no user-involving finance activity for 30 days collapse into Older Settled Trips |
| Create trip | Trip name validation and member add work |
| Invite | Signed-out user returns after login and joins trip |
| Finances | Add/edit/delete expense updates list and totals |
| Payments | Add/edit/delete payment updates settlement calculations |
| Duplicate submit | Rapid double-click does not create duplicate finance records |
| Media upload | Image/video upload shows progress and creates metadata |
| Media preview | Image/video opens in-app |
| Download | Single and bulk download work |
| Documents | Upload/list/preview/download/delete supported documents |
| Google Drive | Select a Drive folder and import nested supported documents |
| Participants | Add/remove/leave behaves correctly |
| Planner | Edit/save/cancel planner content |
| Chat | Messages and polls appear in realtime |
| Polls | Single-choice and multiple-selection polls keep selected state clear |
| Timeline | Activity appears chronologically and grouped media/document batches expand |
| Recap | Trip recap summarizes expenses, payments, media, and documents |
| Analytics | Contribution, owed, owes, and total expense charts render |
| Locations | Start/stop sharing and map updates |
| Notifications | In-app notification appears for another member |
| Push | Browser push appears if permissions and token are valid |
| Email | Notification and formatted release-note broadcast emails send when SMTP is configured |
| PWA | Manifest and installability work |
| Offline | Firestore cache keeps recent data available after network loss |
| What's New | New release id shows popup once and stores dismissal |
| Ads | Banner areas render without blocking core controls |

## Regression Checklist

Use two test accounts when possible.

1. Account A creates a trip.
2. Account A invites Account B.
3. Account B joins from invite link.
4. Account A adds expense split with both users.
5. Account B sees realtime expense.
6. Settlement suggestion appears.
7. Account B records payment.
8. Account A sees realtime payment.
9. Account A uploads image and video.
10. Account B previews and downloads media.
11. Account B uploads a document.
12. Account A previews and downloads document.
13. Account A imports a Google Drive folder.
14. Account B sees imported folder contents.
15. Account A sends chat message and poll.
16. Account B receives chat update and votes.
17. Account B shares location.
18. Account A sees location marker.
19. Account A opens timeline, recap, and analytics.

## Known Verification Limits

`npm.cmd run build` verifies TypeScript and bundle shape. It does not prove:

- Deployed Cloud Functions run correctly.
- SMTP email delivery works.
- Firestore rules allow/deny exactly as intended.
- FCM push reaches every device.
- Google Maps key is configured in deployed environment.
- Google Drive OAuth verification and Picker configuration are valid in production.
- AdSense approval and ad fill are active.
