# Testing and QA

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
| Create trip | Trip name validation and member add work |
| Invite | Signed-out user returns after login and joins trip |
| Finances | Add/edit/delete expense updates list and totals |
| Payments | Add/edit/delete payment updates settlement calculations |
| Duplicate submit | Rapid double-click does not create duplicate finance records |
| Media upload | Image/video upload shows progress and creates metadata |
| Media preview | Image/video opens in-app |
| Download | Single and bulk download work |
| Documents | Upload/list/delete supported documents |
| Participants | Add/remove/leave behaves correctly |
| Planner | Edit/save/cancel planner content |
| Chat | Messages appear in realtime |
| Locations | Start/stop sharing and map updates |
| Notifications | In-app notification appears for another member |
| Push | Browser push appears if permissions and token are valid |
| Email | Notification/broadcast email sends when SMTP is configured |
| Admin | Non-admin blocked, admin can view dashboard |
| PWA | Manifest and installability work |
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
12. Account A sees document.
13. Account A sends chat message.
14. Account B receives chat update.
15. Account B shares location.
16. Account A sees location marker.

## Known Verification Limits

`npm.cmd run build` verifies TypeScript and bundle shape. It does not prove:

- Deployed Cloud Functions run correctly.
- SMTP email delivery works.
- Firestore rules allow/deny exactly as intended.
- FCM push reaches every device.
- Google Maps key is configured in deployed environment.
- AdSense approval and ad fill are active.

