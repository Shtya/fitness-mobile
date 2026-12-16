# Branding page → mobile app

Branding page: `frontend/src/app/[locale]/dashboard/settings/branding`. The app reads `/tenant/branding` (only for the signed-in user's own organization; no token → 401) on every open and on every return to the foreground, saves it on the phone, and redraws every screen when it changes. No new install is needed.

Checked locally on 2026-12-16 (Android emulator, Expo Go, local backend, test accounts in two organizations: "Beta Club" and "Alpha Gym").

| Setting on the page | Where it shows in the app | Light | Dark | State |
|---|---|---|---|---|
| Primary / text on primary | Buttons, selected tabs, checks, progress rings, links | ✓ | ✓ (separate "dark primary") | Works |
| Secondary / accent + their text | Gradients, highlights, chips | ✓ | ✓ (dark secondary optional) | Works |
| Page background, panels, cards, borders, dividers | Every screen behind the content, cards, sheets, lists | ✓ | ✓ (dark palette) | Works |
| Main / secondary / muted text | All text | ✓ | ✓ | Works |
| Success / warning / danger / info | Done sets, alerts, errors, badges | ✓ | ✓ (one set for both) | Works |
| Header start / end / text (optional) | Header block at the top of every screen, the radial menu, the loading screen, the password step of sign-in | ✓ | ✓ | Works |
| Navigation bar / selected tab / other tabs (optional) | The floating bottom bar | ✓ | ✓ | Works |
| Buttons / button text (optional) | Main buttons | ✓ | ✓ | Works |
| Logo for light backgrounds / for dark backgrounds | Menu card, header, sign-in emblem: the app picks the one that reads on the color behind it | ✓ | ✓ | Works |
| Loading screen logo | Above the barbell while the app opens | ✓ | ✓ | **Fixed now** (was never read) |
| Login background | Behind the coach's name on the password step, under a wash of the header colors | ✓ | ✓ | **Fixed now** (was never read) |
| Header banner | Behind every screen header | ✓ | ✓ | Works |
| Default picture | Exercises and recipes without a photo | ✓ | ✓ | Works |
| Latin font / Arabic font | All text (downloaded once, then kept on the phone) | ✓ | ✓ | Works |
| Theme: light / dark / same as phone | First look of the app. A client's own choice in the menu (new moon/sun button) wins and is kept after closing the app | ✓ | ✓ | Works |
| Button style: solid / gradient / outline | Main buttons | ✓ | ✓ | Works |
| Card style: raised / flat / outlined | All cards (3D shadows off for flat/outlined) | ✓ | ✓ | Works |
| Shadows: none / soft / strong | Strength of every soft 3D shadow | ✓ | ✓ | Works |
| Corner radius: small items / buttons / cards | All rounded corners | ✓ | ✓ | Works |
| App name, short name, company, tagline | Sign-in, menu card, loader, about | ✓ | ✓ | Works |
| Support email / phone / website, WhatsApp and social links | Profile → contact, sign-in "contact your coach" | ✓ | ✓ | Works |
| Texts (welcome, login, empty states) in Arabic and English | Sign-in and the empty states of workouts, meals, recipes, reminders, chat, notifications | ✓ | ✓ | Works |
| Bottom tabs and menu items: order and show/hide | The bottom bar and the radial menu (Profile can never be hidden, at least 2 tabs) | ✓ | ✓ | Works |

Isolation: `client-b` (Beta Club) gets only Beta Club's look and `client2-a` (Alpha Gym) only Alpha Gym's. On sign-out the app goes back to the platform look for the email step; after an email is entered, only that coach's look is shown.

Before sign-in (email step) the app always uses the platform's own blue: it does not yet know whose client this is.
