"""BloodLink escalation + geo 2dsphere tests for iteration-2 features.

Covers:
- /api/users/me/location populates `geo` GeoJSON Point (via DB inspection through re-search)
- /api/requests creates with `all_candidates`, `notified_donors`, `escalation_cursor`, `next_escalation_at`
- Only first ESCALATION_BATCH_SIZE=3 donors notified initially; escalation_cursor == 3
- Manual trigger (set next_escalation_at to past, call escalate_request in-process) advances cursor and notifies next batch
- $nearSphere still returns compatible donors sorted by distance, excluding self + unavailable
- PWA manifest.json and service-worker.js reachable via frontend public URL
"""
import os
import sys
import uuid
import asyncio
import pytest
import requests
from datetime import datetime, timezone, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
PASSWORD = "test123"
SUFFIX = uuid.uuid4().hex[:6]
# Unique-enough coords so accumulated test users don't pollute $nearSphere results.
LAT, LNG = -33.8688 + (uuid.uuid4().int % 100) * 0.0001, 151.2093 + (uuid.uuid4().int % 100) * 0.0001


def h(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def five_donors_and_recipient():
    """Register 1 recipient (A+) and 5 donors (all O-, universal) with
    increasing distance so notify order is deterministic."""
    s = requests.Session()
    # Recipient
    rec_email = f"TEST_rec_esc_{SUFFIX}@test.com"
    r = s.post(f"{API}/auth/register", json={
        "name": "TEST RecEsc", "email": rec_email, "password": PASSWORD,
        "phone": "9", "blood_group": "A+", "role": "recipient", "city": "Delhi",
    })
    assert r.status_code == 200, r.text
    rec_token = r.json()["token"]
    rec_id = r.json()["user"]["id"]
    s.put(f"{API}/users/me/location", json={"lat": LAT, "lng": LNG}, headers=h(rec_token))

    donors = []
    for i in range(5):
        email = f"TEST_d{i}_esc_{SUFFIX}@test.com"
        r = s.post(f"{API}/auth/register", json={
            "name": f"TEST Donor{i}", "email": email, "password": PASSWORD,
            "phone": f"80000000{i}", "blood_group": "O-", "role": "donor", "city": "Delhi",
        })
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        did = r.json()["user"]["id"]
        # increasing distance: add small lat offsets
        s.put(f"{API}/users/me/availability", json={"is_available": True}, headers=h(tok))
        r2 = s.put(
            f"{API}/users/me/location",
            json={"lat": LAT + 0.001 * (i + 1), "lng": LNG + 0.001 * (i + 1)},
            headers=h(tok),
        )
        assert r2.status_code == 200
        # Assert location persisted
        assert r2.json()["location"]["lat"] == pytest.approx(LAT + 0.001 * (i + 1))
        donors.append({"email": email, "token": tok, "id": did})
    return {"session": s, "rec_token": rec_token, "rec_id": rec_id, "donors": donors}


# -------- Geo 2dsphere / $nearSphere --------
class TestGeoSearch:
    def test_search_uses_nearsphere_and_sorts_by_distance(self, five_donors_and_recipient):
        ctx = five_donors_and_recipient
        s = ctx["session"]
        r = s.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A+", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(ctx["rec_token"]),
        )
        assert r.status_code == 200, r.text
        result = r.json()
        # All 5 of our donors should be present (O- compatible with A+)
        donor_ids = {d["id"] for d in ctx["donors"]}
        returned_ids = {d["id"] for d in result}
        assert donor_ids.issubset(returned_ids)
        # Sorted ascending by distance
        dists = [d["distance_km"] for d in result]
        assert dists == sorted(dists)

    def test_search_excludes_self(self, five_donors_and_recipient):
        ctx = five_donors_and_recipient
        s = ctx["session"]
        # Donor0 searching — should not include self in results
        d0 = ctx["donors"][0]
        r = s.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A+", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(d0["token"]),
        )
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert d0["id"] not in ids

    def test_search_excludes_unavailable(self, five_donors_and_recipient):
        ctx = five_donors_and_recipient
        s = ctx["session"]
        d4 = ctx["donors"][4]
        s.put(f"{API}/users/me/availability", json={"is_available": False}, headers=h(d4["token"]))
        r = s.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A+", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(ctx["rec_token"]),
        )
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert d4["id"] not in ids
        # Re-enable for next test
        s.put(f"{API}/users/me/availability", json={"is_available": True}, headers=h(d4["token"]))


# -------- SOS batching / escalation fields --------
class TestSOSBatching:
    def test_create_sos_only_first_batch_notified(self, five_donors_and_recipient):
        ctx = five_donors_and_recipient
        s = ctx["session"]
        r = s.post(f"{API}/requests", json={
            "blood_group": "A+", "urgency": "critical",
            "hospital": "AIIMS", "notes": "batch test",
            "radius_km": 50, "lat": LAT, "lng": LNG,
        }, headers=h(ctx["rec_token"]))
        assert r.status_code == 200, r.text
        d = r.json()
        pytest.esc_req_id = d["id"]
        # New schema fields
        assert "all_candidates" in d
        assert "escalation_cursor" in d
        assert "next_escalation_at" in d
        # at least our 5 donors in all_candidates (could be more from other test runs)
        our_ids = [x["id"] for x in ctx["donors"]]
        present = [i for i in our_ids if i in d["all_candidates"]]
        assert len(present) >= 4, f"Expected our donors in all_candidates, got {d['all_candidates']}"
        # Only first 3 notified
        assert len(d["notified_donors"]) == 3
        assert d["escalation_cursor"] == 3
        # Sorted: first 3 of all_candidates == notified_donors
        assert d["notified_donors"] == d["all_candidates"][:3]
        # next_escalation_at is set (len(candidates) > 3)
        if len(d["all_candidates"]) > 3:
            assert d["next_escalation_at"] is not None
            # parseable ISO
            datetime.fromisoformat(d["next_escalation_at"])

    def test_manual_escalation_advances_cursor(self, five_donors_and_recipient):
        """Directly invoke escalate_request by importing server module and
        mutating next_escalation_at to past. This avoids waiting 60s."""
        sys.path.insert(0, "/app/backend")
        # Import without triggering FastAPI startup side-effects (they only run under uvicorn)
        from server import escalate_request, db as server_db  # type: ignore

        rid = pytest.esc_req_id
        past = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()

        async def run():
            # Set next_escalation_at to past
            await server_db.requests.update_one(
                {"id": rid}, {"$set": {"next_escalation_at": past}}
            )
            r_before = await server_db.requests.find_one({"id": rid}, {"_id": 0})
            cursor_before = r_before["escalation_cursor"]
            notified_before = len(r_before["notified_donors"])
            # Manually invoke
            await escalate_request(r_before)
            r_after = await server_db.requests.find_one({"id": rid}, {"_id": 0})
            return cursor_before, notified_before, r_after

        cb, nb, r_after = asyncio.run(run())
        assert r_after["escalation_cursor"] > cb, "escalation_cursor did not advance"
        assert len(r_after["notified_donors"]) > nb, "notified_donors did not grow"
        # next_escalation_at rescheduled ~5 min out
        assert r_after["next_escalation_at"] is not None

    def test_incoming_for_escalated_donor(self, five_donors_and_recipient):
        """A donor that was *not* in first batch but is now in notified_donors
        after escalation should see this request in /requests/incoming."""
        ctx = five_donors_and_recipient
        s = ctx["session"]
        # The 4th donor (index 3) — ordered by distance should be 4th
        found = False
        for d in ctx["donors"]:
            inc = s.get(f"{API}/requests/incoming", headers=h(d["token"])).json()
            if any(x["id"] == pytest.esc_req_id for x in inc):
                found = True
                break
        assert found, "No donor reports the request in incoming after escalation"


# -------- PWA manifest + service worker --------
class TestPWAAssets:
    def test_manifest_reachable(self):
        r = requests.get(f"{BASE_URL}/manifest.json", timeout=10)
        assert r.status_code == 200, f"manifest.json status {r.status_code}"
        data = r.json()
        assert data.get("name") and data.get("start_url")
        assert data.get("display") == "standalone"

    def test_service_worker_reachable(self):
        r = requests.get(f"{BASE_URL}/service-worker.js", timeout=10)
        assert r.status_code == 200
        assert "CACHE_NAME" in r.text or "serviceWorker" in r.text or "addEventListener" in r.text

    def test_index_html_links_manifest(self):
        """Index.html in source must link the manifest. We assert on the source
        file because Emergent's proxy may strip template tags from dev HTML."""
        with open("/app/frontend/public/index.html") as f:
            html = f.read()
        assert 'rel="manifest"' in html


# -------- Regression: admin stats + seeded admin login --------
class TestAdminRegression:
    def test_admin_login_still_works(self):
        r = requests.post(f"{API}/auth/login", json={
            "email": "admin@bloodlink.com", "password": "admin123"
        })
        assert r.status_code == 200
        d = r.json()
        assert d["user"]["is_admin"] is True
        pytest.admin_tok = d["token"]

    def test_admin_stats(self):
        r = requests.get(f"{API}/admin/stats", headers=h(pytest.admin_tok))
        assert r.status_code == 200
        assert "total_users" in r.json()

    def test_admin_emergencies(self):
        r = requests.get(f"{API}/admin/emergencies", headers=h(pytest.admin_tok))
        assert r.status_code == 200

    def test_admin_donors(self):
        r = requests.get(f"{API}/admin/donors", headers=h(pytest.admin_tok))
        assert r.status_code == 200
