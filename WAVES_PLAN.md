# So7baFit Mobile — Production Fix Waves

Status tracker for closing every item from `PRODUCTION_READINESS_REPORT.md`.

## Wave 0 — Plan & constants ✅
- Legal URLs: `https://so7bafit.com/{locale}/privacy` · `https://so7bafit.com/{locale}/policy`
- Production package: `com.so7bafit.app`
- Shared modules: `helpers/legal.js`, `helpers/appIdentity.js`

## Wave 1 — Store configuration blockers ✅
- [x] Remove `USE_EXACT_ALARM` (+ block leftover permissions)
- [x] Add iOS camera / photos / mic usage strings + encryption flag
- [x] Switch bundle/package → `com.so7bafit.app`
- [x] Default cleartext off in `app.json`
- [x] Strip unused Android permissions via `blockedPermissions`

## Wave 2 — Auth / session hardening ✅
- [x] Call `POST /auth/logout` before teardown
- [x] Force-logout unregisters push
- [x] Cold-start validates `/auth/me` when online
- [x] Expose forgot/reset password on backend + wire forgot CTA
- [x] Self-service `DELETE /auth/me` on backend

## Wave 3 — Legal & account UX ✅
- [x] Privacy + Terms links (Profile + Auth)
- [x] In-app Account Deletion flow
- [x] Fix misleading Signup CTA → contact coach
- [x] Wire progress photo upload CTA

## Wave 4 — Security & ops ✅
- [x] Gate Logger noise (no response bodies in prod)
- [x] ErrorBoundary at root
- [x] Replace RestTimer WebView with `expo-av`
- [x] Compress `logo.png` (~2.2MB → ~217KB); boot uses app icon

## Wave 5 — UGC compliance ✅
- [x] Report message / user API (`POST /chat/report` → Feedback)
- [x] Block user API + UI (`POST /chat/block/:userId`)

## Wave 6 — Cleanup & release docs ✅
- [x] Delete unused `react-logo*` assets
- [x] Compress oversized `logo.png`
- [x] Update this plan + checklist notes

## Still manual (console / marketing — cannot fully automate)
- [ ] App Store / Play screenshots & feature graphic (1024×500)
- [ ] Play Data Safety form + Apple App Privacy answers (use report data types)
- [ ] EAS credentials / FCM secrets + first `eas build` after package rename
- [ ] Full reset-password OTP UI (backend ready; mobile currently emails OTP + coach help copy)
- [ ] Optional: wire Sentry DSN when you have a project
- [ ] Run `npx expo prebuild --clean` so `ios/` + Android Java package match `com.so7bafit.app`
