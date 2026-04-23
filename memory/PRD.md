# BloodLink — PRD

## Problem Statement (original)
Build a full-stack mobile-first web app called "BloodLink" — a real-time blood donation and emergency alert platform. Donors/Recipients, SOS with blood group + urgency, GPS matching within radius, in-app alerts with Accept/Decline, request status tracker, chat, notification bell, admin dashboard with stats & emergency map, blood compatibility logic, rate limit 3 SOS/hr.

## Stack (decided)
- Backend: FastAPI + MongoDB (motor) — all routes under `/api`
- Frontend: React 19 + Tailwind + shadcn/ui + react-leaflet (OpenStreetMap)
- Realtime: FastAPI WebSocket at `/api/ws?token=<jwt>`
- Auth: JWT (bcrypt password hashing), seeded admin
- Notifications: In-app only (Twilio/FCM deferred for MVP per user defaults)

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
- 45/45 backend pytest ✅  |  Frontend 8/8 smoke checks ✅

## Next / Backlog
- P1: Auto-escalate to next donor after 5-min silence (background task / periodic job)
- P1: Donor list view toggle (Map/List) on search results page (currently donor search endpoint exists; UI list view on search page to add)
- P1: Twilio SMS OTP + critical-emergency SMS fallback (needs user keys)
- P1: Firebase Cloud Messaging push (needs user keys)
- P2: Dark mode toggle, PWA offline fallback (cached nearby donors)
- P2: Donor stats page, badges (e.g., "5 lives saved")
- P2: 2dsphere geospatial index + $geoWithin for scale
- P2: Split server.py into routers/
- P3: Ordered response for admin `by_blood_group`
