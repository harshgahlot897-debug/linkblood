from fastapi import FastAPI, APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect, status, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import math
import json
import asyncio


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'bloodlink-dev-secret-change-me')
JWT_ALGO = 'HS256'
JWT_EXPIRE_HOURS = 24 * 7

app = FastAPI(title="BloodLink API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# =============== Models ===============
BLOOD_GROUPS = {"A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"}
ROLES = {"donor", "recipient", "both"}
URGENCIES = {"critical", "urgent", "normal"}
STATUSES = {"requested", "donor_found", "en_route", "completed", "cancelled"}


class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    phone: str
    blood_group: str
    role: str = "both"
    city: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    blood_group: str
    role: str
    city: str
    location: Optional[Dict[str, float]] = None
    is_available: bool
    last_donated: Optional[str] = None
    is_admin: bool = False
    created_at: str


class UpdateProfileIn(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    blood_group: Optional[str] = None
    role: Optional[str] = None
    last_donated: Optional[str] = None


class AvailabilityIn(BaseModel):
    is_available: bool


class LocationIn(BaseModel):
    lat: float
    lng: float


class RequestCreateIn(BaseModel):
    blood_group: str
    urgency: str
    hospital: str = ""
    notes: str = ""
    radius_km: float = 10.0
    lat: float
    lng: float


class MessageIn(BaseModel):
    message: str


# =============== Helpers ===============
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_token(token: str) -> Optional[str]:
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        return data.get("sub")
    except Exception:
        return None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    R = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


# Blood compatibility: keys are recipient, values are donors that can give
COMPATIBILITY = {
    "A+": {"A+", "A-", "O+", "O-"},
    "A-": {"A-", "O-"},
    "B+": {"B+", "B-", "O+", "O-"},
    "B-": {"B-", "O-"},
    "AB+": {"A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"},
    "AB-": {"A-", "B-", "O-", "AB-"},
    "O+": {"O+", "O-"},
    "O-": {"O-"},
}


def can_donate_to(donor_bg: str, recipient_bg: str) -> bool:
    return donor_bg in COMPATIBILITY.get(recipient_bg, set())


def user_to_out(u: dict) -> dict:
    return {
        "id": u["id"],
        "name": u["name"],
        "email": u["email"],
        "phone": u["phone"],
        "blood_group": u["blood_group"],
        "role": u["role"],
        "city": u.get("city", ""),
        "location": u.get("location"),
        "is_available": u.get("is_available", False),
        "last_donated": u.get("last_donated"),
        "is_admin": u.get("is_admin", False),
        "created_at": u.get("created_at", now_iso()),
    }


async def get_current_user(creds: HTTPAuthorizationCredentials = Depends(security)):
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    uid = decode_token(creds.credentials)
    if not uid:
        raise HTTPException(status_code=401, detail="Invalid token")
    u = await db.users.find_one({"id": uid}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=401, detail="User not found")
    return u


async def require_admin(user: dict = Depends(get_current_user)):
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")
    return user


# =============== WebSocket Manager ===============
class ConnectionManager:
    def __init__(self):
        self.active: Dict[str, List[WebSocket]] = {}

    async def connect(self, user_id: str, ws: WebSocket):
        await ws.accept()
        self.active.setdefault(user_id, []).append(ws)

    def disconnect(self, user_id: str, ws: WebSocket):
        if user_id in self.active:
            try:
                self.active[user_id].remove(ws)
            except ValueError:
                pass
            if not self.active[user_id]:
                del self.active[user_id]

    async def send_to_user(self, user_id: str, data: dict):
        sockets = self.active.get(user_id, [])
        dead = []
        for ws in sockets:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)


manager = ConnectionManager()


async def push_notification(user_id: str, ntype: str, message: str, request_id: Optional[str] = None):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "type": ntype,
        "message": message,
        "request_id": request_id,
        "is_read": False,
        "created_at": now_iso(),
    }
    await db.notifications.insert_one(doc.copy())
    await manager.send_to_user(user_id, {"event": "notification", "data": {k: v for k, v in doc.items() if k != "_id"}})


# =============== Escalation ===============
ESCALATION_BATCH_SIZE = 3
ESCALATION_INTERVAL_SECONDS = 300  # 5 minutes


async def escalate_request(r: dict) -> None:
    """Notify the next batch of candidates for a still-open request."""
    cursor_idx = r.get("escalation_cursor", 0)
    candidates = r.get("all_candidates", [])
    if cursor_idx >= len(candidates):
        return
    declined = set(r.get("declined_donors", []))
    raw_batch = candidates[cursor_idx: cursor_idx + ESCALATION_BATCH_SIZE]
    next_batch = [d for d in raw_batch if d not in declined]
    new_cursor = cursor_idx + len(raw_batch)
    next_at = (datetime.now(timezone.utc) + timedelta(seconds=ESCALATION_INTERVAL_SECONDS)).isoformat()
    update = {
        "$set": {"escalation_cursor": new_cursor, "next_escalation_at": next_at, "updated_at": now_iso()},
    }
    if next_batch:
        update["$addToSet"] = {"notified_donors": {"$each": next_batch}}
    await db.requests.update_one({"id": r["id"]}, update)
    for did in next_batch:
        await push_notification(
            did,
            "sos_alert",
            f"SOS escalation: {r['urgency'].upper()} need {r['blood_group']} blood",
            r["id"],
        )


async def escalation_loop():
    """Background loop: every 60s advance escalation on open requests."""
    await asyncio.sleep(5)
    while True:
        try:
            now_str = datetime.now(timezone.utc).isoformat()
            cursor = db.requests.find({
                "status": "requested",
                "matched_donor_id": None,
                "next_escalation_at": {"$ne": None, "$lte": now_str},
            }, {"_id": 0})
            async for r in cursor:
                await escalate_request(r)
        except Exception as e:
            logger.error(f"escalation_loop error: {e}")
        await asyncio.sleep(60)


# =============== Startup: seed admin + indexes + escalation ===============
@app.on_event("startup")
async def startup_tasks():
    existing = await db.users.find_one({"email": "admin@bloodlink.com"})
    if not existing:
        admin = {
            "id": str(uuid.uuid4()),
            "name": "Admin",
            "email": "admin@bloodlink.com",
            "password_hash": hash_password("admin123"),
            "phone": "0000000000",
            "blood_group": "O+",
            "role": "both",
            "city": "HQ",
            "location": None,
            "geo": None,
            "is_available": False,
            "last_donated": None,
            "is_admin": True,
            "created_at": now_iso(),
        }
        await db.users.insert_one(admin.copy())
        logger.info("Seeded admin user: admin@bloodlink.com / admin123")

    # 2dsphere index for geospatial queries
    try:
        # Backfill: ensure existing users with location have geo field
        async for u in db.users.find({"location": {"$ne": None}, "$or": [{"geo": None}, {"geo": {"$exists": False}}]}, {"_id": 0}):
            loc = u.get("location") or {}
            if "lat" in loc and "lng" in loc:
                await db.users.update_one(
                    {"id": u["id"]},
                    {"$set": {"geo": {"type": "Point", "coordinates": [loc["lng"], loc["lat"]]}}},
                )
        await db.users.create_index([("geo", "2dsphere")])
        logger.info("Ensured 2dsphere index on users.geo")
    except Exception as e:
        logger.warning(f"Could not create 2dsphere index: {e}")

    # Kick off escalation background task
    asyncio.create_task(escalation_loop())


# =============== Auth ===============
@api_router.post("/auth/register")
async def register(body: RegisterIn):
    if body.blood_group not in BLOOD_GROUPS:
        raise HTTPException(400, "Invalid blood group")
    if body.role not in ROLES:
        raise HTTPException(400, "Invalid role")
    if len(body.password) < 6:
        raise HTTPException(400, "Password must be at least 6 chars")
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "name": body.name,
        "email": body.email.lower(),
        "password_hash": hash_password(body.password),
        "phone": body.phone,
        "blood_group": body.blood_group,
        "role": body.role,
        "city": body.city,
        "location": None,
        "geo": None,
        "is_available": False,
        "last_donated": None,
        "is_admin": False,
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc.copy())
    token = create_token(uid)
    return {"token": token, "user": user_to_out(doc)}


@api_router.post("/auth/login")
async def login(body: LoginIn):
    u = await db.users.find_one({"email": body.email.lower()}, {"_id": 0})
    if not u or not verify_password(body.password, u["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_token(u["id"])
    return {"token": token, "user": user_to_out(u)}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user_to_out(user)


# =============== User profile ===============
@api_router.put("/users/me")
async def update_me(body: UpdateProfileIn, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if "blood_group" in updates and updates["blood_group"] not in BLOOD_GROUPS:
        raise HTTPException(400, "Invalid blood group")
    if "role" in updates and updates["role"] not in ROLES:
        raise HTTPException(400, "Invalid role")
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return user_to_out(u)


@api_router.put("/users/me/availability")
async def toggle_availability(body: AvailabilityIn, user: dict = Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"is_available": body.is_available}})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return user_to_out(u)


@api_router.put("/users/me/location")
async def update_location(body: LocationIn, user: dict = Depends(get_current_user)):
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {
            "location": {"lat": body.lat, "lng": body.lng},
            "geo": {"type": "Point", "coordinates": [body.lng, body.lat]},
        }},
    )
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return user_to_out(u)


@api_router.get("/users/donors/search")
async def search_donors(
    blood_group: str,
    lat: float,
    lng: float,
    radius_km: float = 10.0,
    user: dict = Depends(get_current_user),
):
    if blood_group not in BLOOD_GROUPS:
        raise HTTPException(400, "Invalid blood group")
    compat = COMPATIBILITY.get(blood_group, set())
    # Use 2dsphere $nearSphere for efficient geo lookup (results are already sorted by distance)
    query = {
        "is_available": True,
        "blood_group": {"$in": list(compat)},
        "id": {"$ne": user["id"]},
        "geo": {
            "$nearSphere": {
                "$geometry": {"type": "Point", "coordinates": [lng, lat]},
                "$maxDistance": radius_km * 1000,  # meters
            }
        },
    }
    cursor = db.users.find(query, {"_id": 0, "password_hash": 0})
    donors = await cursor.to_list(1000)
    result = []
    for d in donors:
        loc = d.get("location") or {}
        if "lat" not in loc:
            continue
        dist = haversine_km(lat, lng, loc["lat"], loc["lng"])
        result.append({
            "id": d["id"],
            "name": d["name"],
            "blood_group": d["blood_group"],
            "city": d.get("city", ""),
            "distance_km": round(dist, 2),
            "last_donated": d.get("last_donated"),
            "location": loc,
        })
    return result


# =============== Requests (SOS) ===============
@api_router.post("/requests")
async def create_request(body: RequestCreateIn, user: dict = Depends(get_current_user)):
    if body.blood_group not in BLOOD_GROUPS:
        raise HTTPException(400, "Invalid blood group")
    if body.urgency not in URGENCIES:
        raise HTTPException(400, "Invalid urgency")

    # Rate limit: 3 per hour
    one_hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    recent = await db.requests.count_documents({
        "recipient_id": user["id"],
        "created_at": {"$gte": one_hour_ago},
    })
    if recent >= 3:
        raise HTTPException(429, "Rate limit: max 3 SOS requests per hour")

    rid = str(uuid.uuid4())
    doc = {
        "id": rid,
        "recipient_id": user["id"],
        "recipient_name": user["name"],
        "recipient_phone": user["phone"],
        "blood_group": body.blood_group,
        "urgency": body.urgency,
        "hospital": body.hospital,
        "notes": body.notes,
        "radius_km": body.radius_km,
        "location": {"lat": body.lat, "lng": body.lng},
        "status": "requested",
        "matched_donor_id": None,
        "matched_donor_name": None,
        "notified_donors": [],
        "declined_donors": [],
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }

    # Find compatible, available donors within radius (sorted by distance via 2dsphere)
    compat = COMPATIBILITY.get(body.blood_group, set())
    cursor = db.users.find(
        {
            "is_available": True,
            "blood_group": {"$in": list(compat)},
            "id": {"$ne": user["id"]},
            "geo": {
                "$nearSphere": {
                    "$geometry": {"type": "Point", "coordinates": [body.lng, body.lat]},
                    "$maxDistance": body.radius_km * 1000,
                }
            },
        },
        {"_id": 0, "password_hash": 0},
    )
    donors = await cursor.to_list(1000)
    all_candidates = [d["id"] for d in donors]
    first_batch = all_candidates[:ESCALATION_BATCH_SIZE]
    doc["all_candidates"] = all_candidates
    doc["notified_donors"] = first_batch
    doc["escalation_cursor"] = len(first_batch)
    doc["next_escalation_at"] = (
        datetime.now(timezone.utc) + timedelta(seconds=ESCALATION_INTERVAL_SECONDS)
    ).isoformat() if len(all_candidates) > len(first_batch) else None

    await db.requests.insert_one(doc.copy())

    # Notify first batch
    for d in donors[:ESCALATION_BATCH_SIZE]:
        loc = d.get("location") or {}
        dist = haversine_km(body.lat, body.lng, loc.get("lat", 0), loc.get("lng", 0))
        await push_notification(
            d["id"],
            "sos_alert",
            f"SOS: {body.urgency.upper()} need {body.blood_group} blood ({round(dist,1)}km away)",
            rid,
        )

    return {k: v for k, v in doc.items() if k != "_id"}


@api_router.get("/requests/me")
async def my_requests(user: dict = Depends(get_current_user)):
    cursor = db.requests.find({"recipient_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(500)


@api_router.get("/requests/incoming")
async def incoming_requests(user: dict = Depends(get_current_user)):
    cursor = db.requests.find(
        {
            "notified_donors": user["id"],
            "declined_donors": {"$ne": user["id"]},
            "status": {"$in": ["requested", "donor_found"]},
        },
        {"_id": 0},
    ).sort("created_at", -1)
    items = await cursor.to_list(200)
    # Hide recipient exact location if not matched donor
    out = []
    for r in items:
        if r.get("matched_donor_id") != user["id"]:
            # hide exact location, show only general
            r = dict(r)
            r["location"] = None
        out.append(r)
    return out


@api_router.get("/requests/{rid}")
async def get_request(rid: str, user: dict = Depends(get_current_user)):
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    # Only recipient, matched donor, notified donor, or admin can view
    allowed = user.get("is_admin") or user["id"] == r["recipient_id"] or user["id"] in r.get("notified_donors", [])
    if not allowed:
        raise HTTPException(403, "Forbidden")
    # Privacy: hide exact recipient location unless matched donor or recipient or admin
    if not user.get("is_admin") and user["id"] != r["recipient_id"] and user["id"] != r.get("matched_donor_id"):
        r = dict(r)
        r["location"] = None
    return r


@api_router.post("/requests/{rid}/accept")
async def accept_request(rid: str, user: dict = Depends(get_current_user)):
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    if user["id"] not in r.get("notified_donors", []):
        raise HTTPException(403, "Not invited")
    if r.get("matched_donor_id"):
        raise HTTPException(400, "Already matched")
    await db.requests.update_one(
        {"id": rid},
        {"$set": {
            "matched_donor_id": user["id"],
            "matched_donor_name": user["name"],
            "status": "donor_found",
            "updated_at": now_iso(),
        }},
    )
    await push_notification(r["recipient_id"], "donor_accepted", f"{user['name']} accepted your SOS!", rid)
    await push_notification(user["id"], "match_confirmed", "You are matched. Contact details unlocked.", rid)
    return await db.requests.find_one({"id": rid}, {"_id": 0})


@api_router.post("/requests/{rid}/decline")
async def decline_request(rid: str, user: dict = Depends(get_current_user)):
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    await db.requests.update_one(
        {"id": rid},
        {"$addToSet": {"declined_donors": user["id"]}, "$set": {"updated_at": now_iso()}},
    )
    return {"ok": True}


@api_router.put("/requests/{rid}/status")
async def update_status(rid: str, body: Dict[str, str], user: dict = Depends(get_current_user)):
    new_status = body.get("status")
    if new_status not in STATUSES:
        raise HTTPException(400, "Invalid status")
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    if user["id"] not in (r["recipient_id"], r.get("matched_donor_id")) and not user.get("is_admin"):
        raise HTTPException(403, "Forbidden")
    await db.requests.update_one({"id": rid}, {"$set": {"status": new_status, "updated_at": now_iso()}})
    if new_status == "completed" and r.get("matched_donor_id"):
        await db.users.update_one(
            {"id": r["matched_donor_id"]},
            {"$set": {"last_donated": now_iso()}},
        )
    # Notify both parties
    for uid in [r["recipient_id"], r.get("matched_donor_id")]:
        if uid:
            await push_notification(uid, "status_update", f"Status: {new_status.replace('_', ' ')}", rid)
    return await db.requests.find_one({"id": rid}, {"_id": 0})


# =============== Chat ===============
@api_router.get("/requests/{rid}/messages")
async def get_messages(rid: str, user: dict = Depends(get_current_user)):
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    if user["id"] not in (r["recipient_id"], r.get("matched_donor_id")):
        raise HTTPException(403, "Chat available only to matched parties")
    cursor = db.messages.find({"request_id": rid}, {"_id": 0}).sort("created_at", 1)
    return await cursor.to_list(1000)


@api_router.post("/requests/{rid}/messages")
async def send_message(rid: str, body: MessageIn, user: dict = Depends(get_current_user)):
    r = await db.requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    if user["id"] not in (r["recipient_id"], r.get("matched_donor_id")):
        raise HTTPException(403, "Chat available only to matched parties")
    doc = {
        "id": str(uuid.uuid4()),
        "request_id": rid,
        "sender_id": user["id"],
        "sender_name": user["name"],
        "message": body.message,
        "created_at": now_iso(),
    }
    await db.messages.insert_one(doc.copy())
    # Notify the other party via WS
    other = r["recipient_id"] if user["id"] == r.get("matched_donor_id") else r.get("matched_donor_id")
    if other:
        await manager.send_to_user(other, {"event": "new_message", "data": {k: v for k, v in doc.items() if k != "_id"}})
    return {k: v for k, v in doc.items() if k != "_id"}


# =============== Notifications ===============
@api_router.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    cursor = db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(100)
    return await cursor.to_list(100)


@api_router.put("/notifications/{nid}/read")
async def mark_read(nid: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"is_read": True}})
    return {"ok": True}


@api_router.put("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "is_read": False}, {"$set": {"is_read": True}})
    return {"ok": True}


# =============== Admin ===============
@api_router.get("/admin/stats")
async def admin_stats(user: dict = Depends(require_admin)):
    total_users = await db.users.count_documents({})
    total_donors = await db.users.count_documents({"role": {"$in": ["donor", "both"]}})
    available_donors = await db.users.count_documents({"is_available": True})
    total_requests = await db.requests.count_documents({})
    active_requests = await db.requests.count_documents({"status": {"$in": ["requested", "donor_found", "en_route"]}})
    completed_requests = await db.requests.count_documents({"status": "completed"})

    # By blood group
    by_bg = {}
    for bg in BLOOD_GROUPS:
        by_bg[bg] = await db.users.count_documents({"blood_group": bg})

    # By city
    city_pipeline = [{"$group": {"_id": "$city", "count": {"$sum": 1}}}, {"$sort": {"count": -1}}, {"$limit": 10}]
    by_city = []
    async for c in db.users.aggregate(city_pipeline):
        by_city.append({"city": c["_id"] or "Unknown", "count": c["count"]})

    # Inactive donors (no last_donated or > 6 months) among donors
    six_months_ago = (datetime.now(timezone.utc) - timedelta(days=180)).isoformat()
    inactive = await db.users.count_documents({
        "role": {"$in": ["donor", "both"]},
        "$or": [{"last_donated": None}, {"last_donated": {"$lt": six_months_ago}}],
    })

    return {
        "total_users": total_users,
        "total_donors": total_donors,
        "available_donors": available_donors,
        "total_requests": total_requests,
        "active_requests": active_requests,
        "completed_requests": completed_requests,
        "by_blood_group": by_bg,
        "by_city": by_city,
        "inactive_donors": inactive,
    }


@api_router.get("/admin/emergencies")
async def admin_emergencies(user: dict = Depends(require_admin)):
    cursor = db.requests.find(
        {"status": {"$in": ["requested", "donor_found", "en_route"]}},
        {"_id": 0},
    ).sort("created_at", -1)
    return await cursor.to_list(500)


@api_router.get("/admin/donors")
async def admin_donors(user: dict = Depends(require_admin)):
    cursor = db.users.find(
        {"role": {"$in": ["donor", "both"]}},
        {"_id": 0, "password_hash": 0},
    ).sort("created_at", -1)
    return await cursor.to_list(1000)


# =============== WebSocket ===============
@app.websocket("/api/ws")
async def ws_endpoint(ws: WebSocket, token: str = Query(...)):
    uid = decode_token(token)
    if not uid:
        await ws.close(code=1008)
        return
    await manager.connect(uid, ws)
    try:
        while True:
            await ws.receive_text()  # keepalive
    except WebSocketDisconnect:
        manager.disconnect(uid, ws)
    except Exception:
        manager.disconnect(uid, ws)


@api_router.get("/")
async def root():
    return {"message": "BloodLink API", "version": "1.0"}


# Include router & CORS
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
