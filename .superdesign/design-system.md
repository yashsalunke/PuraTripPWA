# PuraTrip design system

PuraTrip is a mobile-first group travel workspace for planning, shared money,
documents, chat, locations, and memories. The Home page serves both newcomers
and signed-in groups. It must feel practical, companionable, and optimistic.

Use Inter/Roboto sans-serif only. Use sentence case, weights up to 600, compact
copy, and accessible 44px controls. Use MUI's 8px spacing scale with 4px half
steps and 8–16px radii. Use neutral surfaces, one blue primary accent, teal only
as a restrained secondary/status color, one-pixel borders, and quiet shadows.
Support light and dark themes. Never use decorative gradients, glow effects,
glassmorphism, huge text, emoji, generic illustrations, or hover lift/zoom.

The visual signature is a route line: a thin path connecting meaningful stages,
places, or cards. The single rich moment on public Home should preview a real
trip workspace using itinerary, group, and expense information rather than a
decorative stock image. Keep the exact PuraTrip logo wherever a logo appears.

Home hierarchy:
1. Brand/navigation.
2. Clear promise and primary sign-in CTA.
3. Product proof through a crafted trip-workspace preview.
4. Three-step group-trip route.
5. Feature proof grouped by planning, money, coordination, and memories.
6. Closing CTA.

Authenticated Home should prioritize: greeting/context, create/AI actions,
overall balance, next action, active trips, and secondary archived/settled
history. Preserve existing Firebase, feature flags, menus, dialog, navigation,
and all loading/error/empty states.

Tokens are documented in `.superdesign/init/theme.md`; source is `src/App.tsx`
and `src/index.css`.
