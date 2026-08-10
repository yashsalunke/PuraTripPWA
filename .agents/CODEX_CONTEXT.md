# Codex Context

## Current Task
- Apply media preview popup/player behavior in `PuraTripPWADev` and `PuraTripPWA`.

## Notes
- Updated `src/components/MediaTab.tsx` so clicking media no longer opens a browser tab.
- Images open in an in-app dialog.
- Videos open in the same dialog with native player controls.
- Download button behavior remains separate.
- Verification: `npm.cmd run build` passed in both PWA and PWADev.
