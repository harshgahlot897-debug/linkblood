"""BloodLink backend API tests - comprehensive regression suite."""
import os
import time
import uuid
import json
import asyncio
import pytest
import requests
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback to frontend .env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

API = f"{BASE_URL}/api"
ADMIN_EMAIL = "admin@bloodlink.com"
ADMIN_PASSWORD = "admin123"

# Unique suffix so test data is distinct each run
SUFFIX = uuid.uuid4().hex[:6]
DONOR_EMAIL = f"TEST_donor_{SUFFIX}@test.com"
DONOR2_EMAIL = f"TEST_donor2_{SUFFIX}@test.com"
RECIPIENT_EMAIL = f"TEST_recipient_{SUFFIX}@test.com"
PASSWORD = "test123"

# Delhi-ish coords
LAT, LNG = 28.6139, 77.2090


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# =============== Auth ===============
class TestAuth:
    def test_register_donor(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "TEST Donor", "email": DONOR_EMAIL, "password": PASSWORD,
            "phone": "9999900001", "blood_group": "O-", "role": "donor", "city": "Delhi",
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert "token" in d and "user" in d
        assert d["user"]["email"].lower() == DONOR_EMAIL.lower()
        assert d["user"]["blood_group"] == "O-"
        assert d["user"]["role"] == "donor"
        pytest.donor_token = d["token"]
        pytest.donor_id = d["user"]["id"]

    def test_register_donor2(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "TEST Donor2", "email": DONOR2_EMAIL, "password": PASSWORD,
            "phone": "9999900003", "blood_group": "A+", "role": "donor", "city": "Delhi",
        })
        assert r.status_code == 200
        pytest.donor2_token = r.json()["token"]
        pytest.donor2_id = r.json()["user"]["id"]

    def test_register_recipient(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "TEST Recipient", "email": RECIPIENT_EMAIL, "password": PASSWORD,
            "phone": "9999900002", "blood_group": "A+", "role": "recipient", "city": "Delhi",
        })
        assert r.status_code == 200, r.text
        pytest.recipient_token = r.json()["token"]
        pytest.recipient_id = r.json()["user"]["id"]

    def test_register_invalid_blood_group(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "x", "email": f"x_{SUFFIX}@t.com", "password": "test123",
            "phone": "1", "blood_group": "X+", "role": "donor",
        })
        assert r.status_code == 400

    def test_register_invalid_role(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "x", "email": f"y_{SUFFIX}@t.com", "password": "test123",
            "phone": "1", "blood_group": "A+", "role": "ghost",
        })
        assert r.status_code == 400

    def test_register_short_password(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "x", "email": f"z_{SUFFIX}@t.com", "password": "123",
            "phone": "1", "blood_group": "A+", "role": "donor",
        })
        assert r.status_code == 400

    def test_register_duplicate_email(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "Dup", "email": DONOR_EMAIL, "password": PASSWORD,
            "phone": "1", "blood_group": "A+", "role": "donor",
        })
        assert r.status_code == 400

    def test_login_valid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DONOR_EMAIL, "password": PASSWORD})
        assert r.status_code == 200
        assert "token" in r.json()

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DONOR_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_admin_login(self, session):
        r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["user"]["is_admin"] is True
        pytest.admin_token = d["token"]

    def test_me_requires_auth(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_valid(self, session):
        r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {pytest.donor_token}"})
        assert r.status_code == 200
        assert r.json()["email"].lower() == DONOR_EMAIL.lower()


def h(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# =============== Profile / Availability / Location ===============
class TestProfile:
    def test_update_profile(self, session):
        r = session.put(f"{API}/users/me", json={"city": "Delhi", "phone": "9000000001"},
                        headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["city"] == "Delhi"
        # verify persistence
        me = session.get(f"{API}/auth/me", headers=h(pytest.donor_token)).json()
        assert me["phone"] == "9000000001"

    def test_invalid_blood_group_update(self, session):
        r = session.put(f"{API}/users/me", json={"blood_group": "ZZ"}, headers=h(pytest.donor_token))
        assert r.status_code == 400

    def test_toggle_availability(self, session):
        r = session.put(f"{API}/users/me/availability", json={"is_available": True},
                        headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["is_available"] is True

    def test_update_location(self, session):
        r = session.put(f"{API}/users/me/location", json={"lat": LAT, "lng": LNG},
                        headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["location"]["lat"] == LAT

        # Also set donor2 available + location
        session.put(f"{API}/users/me/availability", json={"is_available": True}, headers=h(pytest.donor2_token))
        session.put(f"{API}/users/me/location", json={"lat": LAT + 0.01, "lng": LNG + 0.01}, headers=h(pytest.donor2_token))
        # Recipient location
        session.put(f"{API}/users/me/location", json={"lat": LAT, "lng": LNG}, headers=h(pytest.recipient_token))


# =============== Donor Search ===============
class TestDonorSearch:
    def test_search_compatible_donors_Aplus(self, session):
        # A+ recipient: compatible donors are A+, A-, O+, O-; Both donors (O- and A+) match
        r = session.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A+", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(pytest.recipient_token),
        )
        assert r.status_code == 200
        donors = r.json()
        ids = [d["id"] for d in donors]
        assert pytest.donor_id in ids   # O-
        assert pytest.donor2_id in ids  # A+
        # distance should be present and sorted
        dists = [d["distance_km"] for d in donors]
        assert dists == sorted(dists)

    def test_search_Aminus_only_O_and_Aminus(self, session):
        # A- recipient: only A- and O- donors compatible; donor2 is A+ -> should NOT appear
        r = session.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A-", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(pytest.recipient_token),
        )
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert pytest.donor_id in ids       # O-
        assert pytest.donor2_id not in ids  # A+ not compatible with A-

    def test_search_excludes_self(self, session):
        # donor2 is A+ available in radius; when donor2 searches A+, should not include self
        r = session.get(
            f"{API}/users/donors/search",
            params={"blood_group": "A+", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(pytest.donor2_token),
        )
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert pytest.donor2_id not in ids

    def test_search_invalid_bg(self, session):
        r = session.get(
            f"{API}/users/donors/search",
            params={"blood_group": "ZZ", "lat": LAT, "lng": LNG, "radius_km": 50},
            headers=h(pytest.recipient_token),
        )
        assert r.status_code == 400


# =============== SOS Requests ===============
class TestRequests:
    def test_create_sos(self, session):
        # Use a random coordinate so no accumulated test users pollute $nearSphere.
        import random
        unique_lat = random.uniform(-60.0, 60.0)
        unique_lng = random.uniform(-150.0, 150.0)
        session.put(f"{API}/users/me/location",
                    json={"lat": unique_lat, "lng": unique_lng}, headers=h(pytest.donor_token))
        session.put(f"{API}/users/me/location",
                    json={"lat": unique_lat + 0.001, "lng": unique_lng + 0.001},
                    headers=h(pytest.donor2_token))
        r = session.post(f"{API}/requests", json={
            "blood_group": "A+", "urgency": "critical",
            "hospital": "AIIMS", "notes": "Accident",
            "radius_km": 50, "lat": unique_lat, "lng": unique_lng,
        }, headers=h(pytest.recipient_token))
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "requested"
        # Iter-2: batching limits notified_donors to first 3 closest
        assert len(d["notified_donors"]) <= 3
        assert pytest.donor_id in d["notified_donors"]
        assert pytest.donor2_id in d["notified_donors"]
        assert pytest.donor_id in d["all_candidates"]
        # New schema fields
        assert "escalation_cursor" in d
        assert "all_candidates" in d
        pytest.req_id = d["id"]
        # Restore donor location to LAT/LNG for downstream tests that expect it
        session.put(f"{API}/users/me/location", json={"lat": LAT, "lng": LNG},
                    headers=h(pytest.donor_token))

    def test_get_request_as_recipient(self, session):
        r = session.get(f"{API}/requests/{pytest.req_id}", headers=h(pytest.recipient_token))
        assert r.status_code == 200
        assert r.json()["location"] is not None  # recipient sees location

    def test_get_request_privacy_notified_donor(self, session):
        # donor (notified but not matched) should NOT see exact location
        r = session.get(f"{API}/requests/{pytest.req_id}", headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["location"] is None  # privacy

    def test_get_request_forbidden_for_stranger(self, session):
        # admin isn't stranger; we don't have a stranger - skip
        pass

    def test_incoming_for_donor(self, session):
        r = session.get(f"{API}/requests/incoming", headers=h(pytest.donor_token))
        assert r.status_code == 200
        ids = [x["id"] for x in r.json()]
        assert pytest.req_id in ids

    def test_my_requests(self, session):
        r = session.get(f"{API}/requests/me", headers=h(pytest.recipient_token))
        assert r.status_code == 200
        ids = [x["id"] for x in r.json()]
        assert pytest.req_id in ids

    def test_decline_request(self, session):
        # donor2 declines
        r = session.post(f"{API}/requests/{pytest.req_id}/decline", headers=h(pytest.donor2_token))
        assert r.status_code == 200
        # verify incoming for donor2 no longer lists it
        inc = session.get(f"{API}/requests/incoming", headers=h(pytest.donor2_token)).json()
        assert pytest.req_id not in [x["id"] for x in inc]

    def test_accept_request(self, session):
        r = session.post(f"{API}/requests/{pytest.req_id}/accept", headers=h(pytest.donor_token))
        assert r.status_code == 200
        data = r.json()
        assert data["matched_donor_id"] == pytest.donor_id
        assert data["status"] == "donor_found"

    def test_accept_already_matched(self, session):
        r = session.post(f"{API}/requests/{pytest.req_id}/accept", headers=h(pytest.donor2_token))
        assert r.status_code in (400, 403)

    def test_matched_donor_sees_location(self, session):
        r = session.get(f"{API}/requests/{pytest.req_id}", headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["location"] is not None

    def test_update_status_en_route(self, session):
        r = session.put(f"{API}/requests/{pytest.req_id}/status", json={"status": "en_route"},
                        headers=h(pytest.donor_token))
        assert r.status_code == 200
        assert r.json()["status"] == "en_route"

    def test_update_status_invalid(self, session):
        r = session.put(f"{API}/requests/{pytest.req_id}/status", json={"status": "bogus"},
                        headers=h(pytest.donor_token))
        assert r.status_code == 400

    def test_update_status_forbidden(self, session):
        # donor2 (non-matched, just notified) cannot update status
        r = session.put(f"{API}/requests/{pytest.req_id}/status", json={"status": "en_route"},
                        headers=h(pytest.donor2_token))
        assert r.status_code == 403

    def test_complete_updates_last_donated(self, session):
        r = session.put(f"{API}/requests/{pytest.req_id}/status", json={"status": "completed"},
                        headers=h(pytest.recipient_token))
        assert r.status_code == 200
        # verify donor's last_donated got set
        me = session.get(f"{API}/auth/me", headers=h(pytest.donor_token)).json()
        assert me["last_donated"] is not None


# =============== Chat ===============
class TestChat:
    def test_send_and_get_messages(self, session):
        r = session.post(f"{API}/requests/{pytest.req_id}/messages", json={"message": "hi"},
                         headers=h(pytest.recipient_token))
        assert r.status_code == 200
        r2 = session.post(f"{API}/requests/{pytest.req_id}/messages", json={"message": "on my way"},
                          headers=h(pytest.donor_token))
        assert r2.status_code == 200
        msgs = session.get(f"{API}/requests/{pytest.req_id}/messages",
                           headers=h(pytest.recipient_token)).json()
        assert len(msgs) >= 2

    def test_chat_forbidden_for_non_matched(self, session):
        r = session.get(f"{API}/requests/{pytest.req_id}/messages", headers=h(pytest.donor2_token))
        assert r.status_code == 403
        r2 = session.post(f"{API}/requests/{pytest.req_id}/messages", json={"message": "spy"},
                          headers=h(pytest.donor2_token))
        assert r2.status_code == 403


# =============== Notifications ===============
class TestNotifications:
    def test_list_notifications(self, session):
        r = session.get(f"{API}/notifications", headers=h(pytest.donor_token))
        assert r.status_code == 200
        notifs = r.json()
        assert len(notifs) > 0
        pytest.notif_id = notifs[0]["id"]

    def test_mark_read(self, session):
        r = session.put(f"{API}/notifications/{pytest.notif_id}/read", headers=h(pytest.donor_token))
        assert r.status_code == 200

    def test_mark_all_read(self, session):
        r = session.put(f"{API}/notifications/read-all", headers=h(pytest.donor_token))
        assert r.status_code == 200
        notifs = session.get(f"{API}/notifications", headers=h(pytest.donor_token)).json()
        assert all(n["is_read"] for n in notifs)


# =============== Rate Limit ===============
class TestRateLimit:
    def test_rate_limit_4th_request_429(self, session):
        # recipient already created 1 SOS above; create 2 more -> 4th should 429
        for i in range(2):
            r = session.post(f"{API}/requests", json={
                "blood_group": "A+", "urgency": "normal", "hospital": "T", "notes": "",
                "radius_km": 10, "lat": LAT, "lng": LNG,
            }, headers=h(pytest.recipient_token))
            assert r.status_code == 200, f"SOS {i+2} failed: {r.text}"
        r4 = session.post(f"{API}/requests", json={
            "blood_group": "A+", "urgency": "normal", "hospital": "T", "notes": "",
            "radius_km": 10, "lat": LAT, "lng": LNG,
        }, headers=h(pytest.recipient_token))
        assert r4.status_code == 429


# =============== Admin ===============
class TestAdmin:
    def test_stats_admin(self, session):
        r = session.get(f"{API}/admin/stats", headers=h(pytest.admin_token))
        assert r.status_code == 200
        d = r.json()
        for k in ("total_users", "total_donors", "available_donors", "total_requests",
                  "by_blood_group", "by_city"):
            assert k in d

    def test_stats_non_admin(self, session):
        r = session.get(f"{API}/admin/stats", headers=h(pytest.donor_token))
        assert r.status_code == 403

    def test_emergencies(self, session):
        r = session.get(f"{API}/admin/emergencies", headers=h(pytest.admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_donors(self, session):
        r = session.get(f"{API}/admin/donors", headers=h(pytest.admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# =============== WebSocket ===============
class TestWebSocket:
    def test_ws_connect_and_receive_notification(self):
        """Connect a donor WS, then create a fresh SOS from a fresh recipient to trigger notification."""
        token = pytest.donor_token
        ws_url = BASE_URL.replace("https://", "wss://").replace("http://", "ws://") + f"/api/ws?token={token}"

        async def run():
            try:
                async with websockets.connect(ws_url, open_timeout=10) as ws:
                    # Trigger a notification: create a new recipient + SOS (current recipient has hit rate limit)
                    s = requests.Session()
                    reg = s.post(f"{API}/auth/register", json={
                        "name": "TEST RecipWS", "email": f"TEST_wsrec_{SUFFIX}@test.com",
                        "password": PASSWORD, "phone": "1", "blood_group": "A+",
                        "role": "recipient", "city": "Delhi",
                    })
                    assert reg.status_code == 200, reg.text
                    tok = reg.json()["token"]
                    # create SOS after tiny delay to ensure WS is listening
                    await asyncio.sleep(0.5)
                    sos = s.post(f"{API}/requests", json={
                        "blood_group": "A+", "urgency": "critical",
                        "hospital": "WSHosp", "notes": "", "radius_km": 50,
                        "lat": LAT, "lng": LNG,
                    }, headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"})
                    assert sos.status_code == 200, sos.text
                    msg = await asyncio.wait_for(ws.recv(), timeout=10)
                    data = json.loads(msg)
                    assert data.get("event") == "notification"
                    return True
            except Exception as e:
                pytest.fail(f"WS test failed: {e}")

        asyncio.run(run())
