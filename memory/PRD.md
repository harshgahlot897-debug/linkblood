# BloodLink — PRD

## Problem Statement (original)
Build a full-stack mobile-first web app called "BloodLink" — a real-time blood donation and emergency alert platform. Donors/Recipients, SOS with blood group + urgency, GPS matching within radius, in-app alerts with Accept/Decline, request status tracker, chat, notification bell, admin dashboard with stats & emergency map, blood compatibility logic, rate limit 3 SOS/hr.

## Stack (decided)
- Backend: FastAPI + MongoDB (motor) — all routes under `/api`
- Frontend: React 19 + Tailwind + shadcn/ui + react-leaflet (OpenStreetMap)
- Realtime: FastAPI WebSocket at `/api/ws?token=<jwt>`
- Auth: JWT (bcrypt password hashing), seeded admin
- Notifications: In-app only (Twilio/FCM deferred for MVP per user defaults)

## Implemented — v1.2 (Feb 2026 · iteration 3)
- **Laptop GPS fix**: `useGeolocation` now tries high-accuracy first (6s timeout for laptops without GPS) → falls back to low-accuracy/WiFi (15s, stale allowed) → surfaces friendly error messages (permission/unavailable/timeout).
- **Manual location dialog** (shadcn Dialog): 8 Indian-metro quick-pick presets + free-form lat/lng entry; wired into Dashboard, SOS form, and /donors page.
- Dashboard: "Detect GPS" + "Set manually" buttons side-by-side.

## Implemented — v1.1 (Feb 2026 · iteration 2)
- **2dsphere index** on `users.geo` (GeoJSON Point); donor search + SOS matching now use `$nearSphere` with `$maxDistance`
- **Batched SOS + 5-min auto-escalation**: SOS only notifies top-3 nearest first; `escalation_loop` background task advances cursor every 60s and alerts the next batch when `next_escalation_at` elapses (declined donors skipped)
- **`/donors` search page** with Map ⇄ List view toggle + localStorage offline fallback cache
- **PWA**: `manifest.json` + `service-worker.js` (registered in `index.js`); theme-color set to rose
- Bottom nav updated to 6 items (+ Donors)

## Implemented — v1 (Feb 2026)
- Auth: register/login/me, JWT, seeded admin (admin@bloodlink.com / admin123)
- Profile: update, availability toggle, GPS location update
- Donor search with haversine + blood-group compatibility (O- universal donor, AB+ universal recipient)
- SOS create with rate limit 3/hr, auto-notify matched nearby donors
- Accept/Decline/Status (requested → donor_found → en_route → completed); last_donated auto-updated on completion
- Chat between matched parties (recipient + donor); 403 for others
- Notifications list + mark read + unread counter in header
- Admin dashboard: stats, by_blood_group, by_city, active emergencies map, inactive-donor flag (>6 months)
- WebSocket real-time notifications + chat events
- Mobile-first UI with bottom nav, sticky header, Leaflet map + circle radius, status tracker, SOS pulse animation

## Tested
- v1.1: **58/58 backend pytest ✅** (45 regression + 13 new geospatial/escalation). Frontend routes wired; `/manifest.json` + `/service-worker.js` reachable.
- v1: 45/45 backend pytest ✅  |  Frontend 8/8 smoke checks ✅

## Next / Backlog
- P1: Twilio SMS OTP + critical-emergency SMS fallback (needs user keys — phone placeholder provided but SID/Token missing)
- P1: Firebase Cloud Messaging push (needs user keys — JSON config not provided)
- P2: Dark mode toggle (deferred by user)
- P2: Donor stats page, badges (e.g., "5 lives saved")
- P2: 2dsphere geospatial index + $geoWithin for scale
- P2: Split server.py into routers/
- P3: Ordered response for admin `by_blood_group`
