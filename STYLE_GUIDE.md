# PuraTrip UI Style Guide

## Source of truth

- Theme implementation: `src/App.tsx`
- Global CSS: `src/index.css`
- Component-specific CSS: `src/App.css`
- Use MUI theme tokens (`primary.main`, `text.secondary`, `divider`, etc.) before adding hard-coded colors.

## Privacy and help copy

Use plain language for adults aged 18 and over. Keep optional consent choices separate and off by default; never imply that browser permission alone enables app notifications. Explain who sees shared information, what withdrawal changes, and the difference between a deletion request and completed cleanup. Keep Privacy choices and contact help reachable before onboarding and after withdrawal. Avoid claiming anonymous account-linked analytics, verified identity, instant erasure or legal certification. Technical release/provider tasks belong in engineering documentation.

## Brand direction

PuraTrip should feel practical, companionable, optimistic, and travel-friendly. Its visual world is maps, routes, and natural travel light. Prefer clear hierarchy, generous touch targets, restrained decoration, and copy that helps a group act quickly. Use a subtle route line as the recurring signature; keep rich colour concentrated in travel artwork and meaningful finance or itinerary data.

## Colour palette

| Role | Light mode | Dark mode | Use |
| --- | --- | --- | --- |
| Primary | `#2457D6` | `#7BA7FF` | Brand actions, links, active states |
| Primary light | `#5E8BFF` | `#A9C4FF` | Highlights and focus surfaces |
| Primary dark | `#173EA4` | `#3F6DD8` | Hover/pressed emphasis |
| Secondary teal | `#087D73` | `#5ED6C6` | Collaboration, invitations, positive accents |
| Success | `#2E7D32` | `#63D471` | Settled, complete, successful |
| Error | `#C62828` | `#FF8A8A` | Destructive actions and errors |
| Warning | `#B26A00` | `#FFD166` | Attention, pending, finance warnings |
| Info | `#0277BD` | `#67D7F0` | Informational content |
| Background | `#F7F9FC` | `#10151D` | App canvas |
| Surface | `#FFFFFF` | `#171D27` | Cards, dialogs, panels |
| Text | `#182230` | `#F2F5F9` | Primary text |
| Muted text | `#5B677A` | `#B8C2D0` | Supporting text |
| Divider | `#D8E0EA` | `rgba(221, 230, 243, 0.14)` | Borders and separators |

Use white or the theme contrast text on filled buttons. Do not use colour as the only signal; pair status colours with text, icons, or labels.

## Typography

- Font stack: `Inter`, `Roboto`, `Helvetica`, `Arial`, sans-serif.
- Use MUI `Typography` variants instead of ad-hoc font sizes.
- Headings: short and primarily `600`; use size and colour for hierarchy rather than weights above `600`.
- Supporting text: `body2` or `caption` with `text.secondary`.
- Use sentence case for headings, buttons, labels, and overlines. Keep overlines at normal tracking.
- Finance values and user-specific settlement copy must remain highly legible; use whole-rupee formatting and “You pay” / “You get” wording.

## Layout and spacing

- Mobile-first; minimum layout width is `320px`.
- Use MUI spacing and responsive `sx` values rather than fixed pixel layouts.
- Keep cards and dialogs visually grouped with consistent padding and rounded corners.
- Preserve safe-area spacing for fixed mobile controls.
- Desktop header height: `72px`; mobile header height: `60px`.
- Keep primary actions easy to reach and avoid horizontal overflow.

## Components and interaction

- Primary action: contained `primary` button.
- Secondary action: outlined or `secondary` button.
- Destructive action: `error`, with a confirmation step when data may be lost.
- Prefer `Card`, `Dialog`, `Alert`, `Chip`, `Tabs`, and `Stack` from MUI for consistent behavior.
- Cards use a quiet divider border. Light mode may use `0 6px 20px rgba(24, 34, 48, 0.06)`; dark mode uses surface steps and borders without a shadow.
- Do not lift or scale cards and media on hover. Use a quick background or border-colour change; keep press feedback subtle.
- Avoid hue gradients on app surfaces. Semantic colour communicates status, while the primary accent identifies the main action or selection.
- Touch targets should be at least `44px` on coarse pointers.
- Provide visible focus states, meaningful labels, keyboard support, and reduced-motion behavior.
- Use `prefers-reduced-motion: reduce`; never make essential information depend on animation.

## Imagery and brand assets

- Preserve the official PuraTrip logo and exact app screenshots in marketing assets.
- Prefer clean travel imagery with natural light, real people, maps, or trip-planning context.
- Reserve `/social-preview.png` for Open Graph and Twitter link previews rather than placing it inside the product UI.
- Avoid cluttered gradients, excessive shadows, fake UI screenshots, and unreadable text embedded in images.

## Do / avoid

- Do use theme tokens, semantic status colours, concise copy, and real responsive testing.
- Do group related information with spacing and dividers before adding another card.
- Avoid introducing a new colour without adding it to the theme and this guide.
- Avoid repeated equal cards when a route sequence, list, or dominant content panel gives the screen clearer hierarchy.
- Avoid inline one-off styling when an existing MUI variant or shared token covers the need.
- Avoid relying on colour alone for finance, error, permission, or trip status.
