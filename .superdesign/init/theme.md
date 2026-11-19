# Theme

## Compact token summary

- Framework: React 19 + Vite 7 + MUI 7, Emotion `sx` styling.
- Font: Inter, then Roboto/Helvetica/Arial. Headings, buttons, overlines: max 600.
- Light: primary `#2457D6`, secondary `#087D73`, canvas `#F7F9FC`, paper
  `#FFFFFF`, text `#182230` / `#5B677A`, divider `#D8E0EA`.
- Dark: primary `#7BA7FF`, secondary `#5ED6C6`, canvas `#10151D`, paper
  `#171D27`, text `#F2F5F9` / `#B8C2D0`, divider rgba white 14%.
- Radius: base 8px. Buttons 8px. Cards normally 8px with quiet light shadow and
  one-pixel border; dark cards have no shadow.
- Spacing follows MUI's 8px scale, with 4px half steps. Touch targets: 44px.
- Breakpoints: MUI defaults (`sm` 600, `md` 900, `lg` 1200, `xl` 1536).
- Motion: 120–160ms state transitions; reduced-motion disables animation.
- Direction: practical, companionable travel workspace. One blue accent, quiet
  neutral surfaces, route-line motif, no decorative gradients/glows.

## Raw global CSS

```css
:root { font-family: Inter, Roboto, Helvetica, Arial, sans-serif; color-scheme: light dark; font-synthesis: none; text-rendering: optimizeLegibility; -webkit-font-smoothing: antialiased; --app-header-height: 60px; --app-header-offset: calc(var(--app-header-height) + env(safe-area-inset-top, 0px)); --app-fixed-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); --app-fixed-bottom-raised: calc(80px + env(safe-area-inset-bottom, 0px)); }
@media (min-width: 900px) { :root { --app-header-height: 72px; } }
* { box-sizing: border-box; }
html, body, #root { min-width: 320px; min-height: 100vh; margin: 0; }
body { overflow-x: hidden; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }
@media (pointer: coarse) { .MuiButton-root, .MuiIconButton-root, .MuiTab-root { min-height: 44px; } .MuiIconButton-root { min-width: 44px; } .MuiButton-root:active, .MuiIconButton-root:active { transform: scale(0.97); } }
a { color: inherit; } img, video { max-width: 100%; }
```

## MUI theme source

The complete provider is `src/App.tsx`. Core values:

```tsx
createTheme({
  palette: { mode, primary: { main: isDark ? '#7BA7FF' : '#2457D6' }, secondary: { main: isDark ? '#5ED6C6' : '#087D73' }, background: { default: isDark ? '#10151D' : '#F7F9FC', paper: isDark ? '#171D27' : '#FFFFFF' }, text: { primary: isDark ? '#F2F5F9' : '#182230', secondary: isDark ? '#B8C2D0' : '#5B677A' }, divider: isDark ? 'rgba(221, 230, 243, 0.14)' : '#D8E0EA' },
  typography: { fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif', button: { textTransform: 'none', fontWeight: 600 }, h4: { fontWeight: 600 }, h5: { fontWeight: 600 }, h6: { fontWeight: 600 }, overline: { fontWeight: 600, letterSpacing: 0, textTransform: 'none' } },
  shape: { borderRadius: 8 },
  components: { MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { fontWeight: 600, borderRadius: 8 } } }, MuiCard: { styleOverrides: { root: { backgroundImage: 'none', border: isDark ? '1px solid rgba(221, 230, 243, 0.14)' : '1px solid #D8E0EA', boxShadow: isDark ? 'none' : '0 6px 20px rgba(24, 34, 48, 0.06)' } } } }
})
```
