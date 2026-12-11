import os
import uuid
import secrets
import logging
import asyncio
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal

import bcrypt
import jwt
import requests
from dotenv import load_dotenv
from fastapi import (FastAPI, APIRouter, HTTPException, Depends, UploadFile, File,
                     WebSocket, WebSocketDisconnect, Response, Request)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from cryptography.fernet import Fernet, InvalidToken

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_SECRET = os.environ["JWT_SECRET"]
APP_NAME = os.environ.get("APP_NAME", "tableside")
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("tableside")

app = FastAPI(title="Tableside")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)

OPEN_STATUSES = ["pending", "accepted", "in_progress"]
ONLINE_WINDOW = 70
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def now():
    return datetime.now(timezone.utc)


def iso(dt=None):
    return (dt or now()).isoformat()


def new_id():
    return str(uuid.uuid4())


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


def make_token(payload: dict, days: int) -> str:
    return jwt.encode({**payload, "exp": now() + timedelta(days=days)}, JWT_SECRET, algorithm="HS256")


def gen_password() -> str:
    return "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(10))


def gen_pair_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))


def is_online(last_seen: Optional[str]) -> bool:
    if not last_seen:
        return False
    return (now() - datetime.fromisoformat(last_seen)).total_seconds() < ONLINE_WINDOW


NO_ID = {"_id": 0}
RESTAURANT_PUBLIC = {"_id": 0, "password_hash": 0, "password_version": 0, "password_enc": 0}
fernet = Fernet(os.environ["PASSWORD_ENC_KEY"].encode())


def enc_pw(pw: str) -> str:
    return fernet.encrypt(pw.encode()).decode()


def dec_pw(token: Optional[str]) -> Optional[str]:
    if not token:
        return None
    try:
        return fernet.decrypt(token.encode()).decode()
    except InvalidToken:
        return None


# ---------- Object storage ----------
_storage_key = None


def init_storage(force=False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ.get("EMERGENT_LLM_KEY")}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def put_object(path, data, content_type):
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": init_storage(), "Content-Type": content_type},
                        data=data, timeout=120)
    if resp.status_code == 404:
        resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                            headers={"X-Storage-Key": init_storage(True), "Content-Type": content_type},
                            data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path):
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    if resp.status_code == 404:
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(True)}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------- Realtime hub ----------
class Hub:
    def __init__(self):
        self.conns = {}  # restaurant_id -> {ws: scope}

    def add(self, rid, ws, scope, role, device_id=None):
        self.conns.setdefault(rid, {})[ws] = (scope, role, device_id)

    async def kick(self, rid, role=None, device_id=None):
        for ws, (_, r, d) in list(self.conns.get(rid, {}).items()):
            if (role and r != role) or (device_id and d != device_id):
                continue
            self.remove(rid, ws)
            try:
                await ws.close(code=4401)
            except Exception:
                pass

    def remove(self, rid, ws):
        self.conns.get(rid, {}).pop(ws, None)

    async def broadcast(self, rid, message, table_id=None):
        for ws, (scope, _, _) in list(self.conns.get(rid, {}).items()):
            if scope != "staff" and table_id != "*" and scope != table_id:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                self.remove(rid, ws)


hub = Hub()


# ---------- Auth / principals ----------
async def principal_from_token(token: str) -> dict:
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired. Please sign in again.")
    role = data.get("role")
    if role == "admin":
        admin = await db.admins.find_one({"id": data["sub"]}, {"_id": 0, "password_hash": 0})
        if not admin:
            raise HTTPException(401, "Invalid session")
        return {"role": "admin", "admin": admin}
    if role == "restaurant":
        r = await db.restaurants.find_one({"id": data["sub"]}, {"_id": 0})
        if not r or r.get("password_version") != data.get("pv"):
            raise HTTPException(401, "Invalid session")
        if r["status"] != "active":
            raise HTTPException(403, "This restaurant account is not active.")
        return {"role": "restaurant", "restaurant_id": r["id"], "scope": "staff"}
    if role == "device":
        d = await db.devices.find_one({"id": data["sub"]}, {"_id": 0})
        if not d or d.get("token_version") != data.get("ver"):
            raise HTTPException(401, "This iPad is no longer paired.")
        if d["status"] != "active":
            raise HTTPException(403, "This iPad has been disabled.")
        r = await db.restaurants.find_one({"id": d["restaurant_id"]}, {"status": 1})
        if not r or r["status"] != "active":
            raise HTTPException(403, "This restaurant account is not active.")
        await db.devices.update_one({"id": d["id"]}, {"$set": {"last_seen": iso()}})
        return {"role": "device", "device": d, "restaurant_id": d["restaurant_id"],
                "scope": "staff" if d["kind"] == "staff" else d["table_id"]}
    raise HTTPException(401, "Invalid session")


async def get_principal(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    if not creds:
        raise HTTPException(401, "Not authenticated")
    return await principal_from_token(creds.credentials)


async def require_admin(p=Depends(get_principal)):
    if p["role"] != "admin":
        raise HTTPException(403, "Owner access only")
    return p


async def require_staff(p=Depends(get_principal)):
    if p["role"] == "restaurant" or (p["role"] == "device" and p["device"]["kind"] == "staff"):
        return p
    raise HTTPException(403, "Staff access only")


async def require_customer(p=Depends(get_principal)):
    if p["role"] == "device" and p["device"]["kind"] == "customer":
        return p
    raise HTTPException(403, "Customer iPad only")


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?")


async def check_lockout(identifier: str):
    since = iso(now() - timedelta(minutes=15))
    fails = await db.login_attempts.count_documents({"identifier": identifier, "at": {"$gte": since}})
    if fails >= 8:
        raise HTTPException(429, "Too many failed attempts. Try again in 15 minutes.")


async def record_fail(identifier: str):
    await db.login_attempts.insert_one({"identifier": identifier, "at": iso()})


# ---------- Models ----------
class AdminLogin(BaseModel):
    email: str
    password: str


class RestaurantLogin(BaseModel):
    restaurant_code: str
    password: str


class PairIn(BaseModel):
    code: str


class RestaurantIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    tagline: str = ""
    address: str = ""
    phone: str = ""
    contact_email: str = ""
    currency: str = "CAD"
    brand_color: str = "#C2410C"
    logo_url: str = ""
    menu_theme: Literal["light", "dark"] = "light"


class RestaurantUpdate(BaseModel):
    name: Optional[str] = None
    tagline: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    contact_email: Optional[str] = None
    currency: Optional[str] = None
    brand_color: Optional[str] = None
    logo_url: Optional[str] = None
    menu_theme: Optional[Literal["light", "dark"]] = None
    status: Optional[Literal["active", "inactive", "suspended"]] = None


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    kind: Literal["food", "kids", "drink"]
    sort_order: int = 0


class ItemIn(BaseModel):
    category_id: str
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    price: float = Field(ge=0)
    image_url: str = ""
    available: bool = True
    vegan: bool = False
    sort_order: int = 0


class TablesIn(BaseModel):
    numbers: List[str] = Field(min_length=1, max_length=200)


class DeviceIn(BaseModel):
    kind: Literal["customer", "staff"]
    table_id: Optional[str] = None
    label: str = ""


class DeviceUpdate(BaseModel):
    table_id: Optional[str] = None
    label: Optional[str] = None
    status: Optional[Literal["active", "disabled"]] = None


class OrderLine(BaseModel):
    item_id: str
    quantity: int = Field(ge=1, le=50)


RequestType = Literal["order", "water", "condiments", "napkins", "cutlery", "waiter", "bill", "container", "custom"]


class ServiceRequestIn(BaseModel):
    type: RequestType
    items: List[OrderLine] = []
    details: str = Field("", max_length=300)
    note: str = Field("", max_length=300)


class StatusIn(BaseModel):
    status: Literal["accepted", "in_progress", "completed", "cancelled"]


# ---------- Auth routes ----------
@api.post("/auth/admin/login")
async def admin_login(body: AdminLogin, request: Request):
    email = body.email.strip().lower()
    key = f"admin:{email}:{client_ip(request)}"
    await check_lockout(key)
    admin = await db.admins.find_one({"email": email})
    if not admin or not verify_pw(body.password, admin["password_hash"]):
        await record_fail(key)
        raise HTTPException(401, "Incorrect email or password")
    return {"token": make_token({"sub": admin["id"], "role": "admin"}, 7),
            "admin": {"id": admin["id"], "email": admin["email"], "name": admin.get("name", "Owner")}}


@api.post("/auth/restaurant/login")
async def restaurant_login(body: RestaurantLogin, request: Request):
    code = body.restaurant_code.strip().upper()
    key = f"rest:{code}:{client_ip(request)}"
    await check_lockout(key)
    r = await db.restaurants.find_one({"code": code})
    if not r or not verify_pw(body.password, r["password_hash"]):
        await record_fail(key)
        raise HTTPException(401, "Incorrect restaurant ID or password")
    if r["status"] != "active":
        raise HTTPException(403, f"This restaurant account is {r['status']}. Contact your platform provider.")
    return {"token": make_token({"sub": r["id"], "role": "restaurant", "pv": r["password_version"]}, 14),
            "restaurant": {"id": r["id"], "name": r["name"], "code": r["code"]}}


QUICK_ACCESS = os.environ.get("QUICK_ACCESS", "false").lower() == "true"


class QuickRestaurant(BaseModel):
    restaurant_code: str


def require_quick():
    if not QUICK_ACCESS:
        raise HTTPException(403, "Password-free access is turned off.")


@api.get("/auth/quick-access")
async def quick_access_status():
    return {"enabled": QUICK_ACCESS}


@api.post("/auth/quick/admin")
async def quick_admin():
    require_quick()
    admin = await db.admins.find_one({"email": os.environ["ADMIN_EMAIL"].strip().lower()})
    return {"token": make_token({"sub": admin["id"], "role": "admin"}, 1)}


@api.post("/auth/quick/restaurant")
async def quick_restaurant(body: QuickRestaurant):
    require_quick()
    r = await db.restaurants.find_one({"code": body.restaurant_code.strip().upper()})
    if not r:
        raise HTTPException(404, "No restaurant with that ID")
    if r["status"] != "active":
        raise HTTPException(403, f"This restaurant account is {r['status']}.")
    return {"token": make_token({"sub": r["id"], "role": "restaurant", "pv": r["password_version"]}, 1)}


@api.get("/auth/me")
async def me(p=Depends(get_principal)):
    if p["role"] == "admin":
        return {"role": "admin", "admin": p["admin"]}
    r = await db.restaurants.find_one({"id": p["restaurant_id"]}, RESTAURANT_PUBLIC)
    out = {"role": p["role"], "restaurant": r}
    if p["role"] == "device":
        out["device"] = {k: p["device"].get(k) for k in ("id", "kind", "table_id", "label")}
    return out


@api.post("/devices/pair")
async def pair_device(body: PairIn, request: Request):
    code = body.code.strip().upper()
    key = f"pair:{client_ip(request)}"
    await check_lockout(key)
    d = await db.devices.find_one({"pair_code": code})
    if not d:
        await record_fail(key)
        raise HTTPException(404, "That pairing code is not valid.")
    if d["status"] != "active":
        raise HTTPException(403, "This iPad has been disabled.")
    r = await db.restaurants.find_one({"id": d["restaurant_id"]}, {"status": 1})
    if not r or r["status"] != "active":
        raise HTTPException(403, "This restaurant account is not active.")
    ver = d.get("token_version", 0) + 1
    await db.devices.update_one({"id": d["id"]}, {"$set": {
        "pair_code": None, "token_version": ver, "paired": True, "paired_at": iso(), "last_seen": iso()}})
    return {"token": make_token({"sub": d["id"], "role": "device", "ver": ver}, 3650), "kind": d["kind"]}


# ---------- Files ----------
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif", "svg": "image/svg+xml"}


@api.post("/admin/upload")
async def upload(file: UploadFile = File(...), p=Depends(require_admin)):
    ext = (file.filename.rsplit(".", 1)[-1] if "." in file.filename else "").lower()
    if ext not in MIME:
        raise HTTPException(400, "Please upload a JPG, PNG, WEBP, GIF or SVG image.")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(400, "Image must be under 8 MB.")
    path = f"{APP_NAME}/uploads/{uuid.uuid4()}.{ext}"
    result = await asyncio.to_thread(put_object, path, data, MIME[ext])
    await db.files.insert_one({"id": new_id(), "storage_path": result["path"], "original_filename": file.filename,
                               "content_type": MIME[ext], "size": result.get("size"), "is_deleted": False,
                               "created_at": iso()})
    return {"url": f"/api/files/{result['path']}"}


@api.get("/files/{path:path}")
async def get_file(path: str):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(404, "File not found")
    data, ctype = await asyncio.to_thread(get_object, path)
    return Response(content=data, media_type=record.get("content_type", ctype),
                    headers={"Cache-Control": "public, max-age=86400"})


# ---------- Admin: restaurants ----------
async def unique_code() -> str:
    while True:
        code = str(secrets.randbelow(900000) + 100000)
        if not await db.restaurants.find_one({"code": code}):
            return code


async def get_restaurant_or_404(rid: str) -> dict:
    r = await db.restaurants.find_one({"id": rid}, RESTAURANT_PUBLIC)
    if not r:
        raise HTTPException(404, "Restaurant not found")
    return r


async def counts_by_restaurant(coll, match=None):
    pipeline = ([{"$match": match}] if match else []) + [{"$group": {"_id": "$restaurant_id", "n": {"$sum": 1}}}]
    return {d["_id"]: d["n"] async for d in db[coll].aggregate(pipeline)}


class AdminMeIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


@api.put("/admin/me")
async def update_admin_me(body: AdminMeIn, p=Depends(require_admin)):
    await db.admins.update_one({"id": p["admin"]["id"]}, {"$set": {"name": body.name.strip()}})
    return await db.admins.find_one({"id": p["admin"]["id"]}, {"_id": 0, "password_hash": 0})


@api.post("/admin/change-password")
async def change_admin_password(body: ChangePasswordIn, request: Request, p=Depends(require_admin)):
    key = f"adminpw:{p['admin']['id']}:{client_ip(request)}"
    await check_lockout(key)
    admin = await db.admins.find_one({"id": p["admin"]["id"]})
    if not verify_pw(body.current_password, admin["password_hash"]):
        await record_fail(key)
        raise HTTPException(400, "Current password is incorrect")
    await db.admins.update_one({"id": admin["id"]}, {"$set": {"password_hash": hash_pw(body.new_password)}})
    return {"ok": True}


@api.get("/admin/stats")
async def admin_stats(p=Depends(require_admin)):
    since = iso(now() - timedelta(seconds=ONLINE_WINDOW))
    return {
        "restaurants": await db.restaurants.count_documents({}),
        "active_restaurants": await db.restaurants.count_documents({"status": "active"}),
        "devices": await db.devices.count_documents({}),
        "online_devices": await db.devices.count_documents({"last_seen": {"$gte": since}}),
        "open_requests": await db.requests.count_documents({"status": {"$in": OPEN_STATUSES}}),
    }


@api.get("/admin/restaurants")
async def list_restaurants(p=Depends(require_admin)):
    items = await db.restaurants.find({}, {"_id": 0, "password_hash": 0, "password_version": 0}).sort("created_at", -1).to_list(5000)
    tables = await counts_by_restaurant("tables")
    devices = await counts_by_restaurant("devices")
    menu = await counts_by_restaurant("menu_items")
    open_req = await counts_by_restaurant("requests", {"status": {"$in": OPEN_STATUSES}})
    for r in items:
        r["password"] = dec_pw(r.pop("password_enc", None))
        r.update(tables=tables.get(r["id"], 0), devices=devices.get(r["id"], 0),
                 menu_items=menu.get(r["id"], 0), open_requests=open_req.get(r["id"], 0))
    return items


class NewRestaurantIn(RestaurantIn):
    categories: List[CategoryIn] = Field(default=[], max_length=50)
    table_count: int = Field(default=0, ge=0, le=300)


@api.post("/admin/restaurants")
async def create_restaurant(body: NewRestaurantIn, p=Depends(require_admin)):
    password = gen_password()
    doc = {**body.model_dump(exclude={"categories", "table_count"}), "id": new_id(), "code": await unique_code(), "status": "active",
           "password_hash": hash_pw(password), "password_enc": enc_pw(password), "password_version": 1, "created_at": iso(), "updated_at": iso()}
    doc["currency"] = doc["currency"].upper()
    await db.restaurants.insert_one(doc)
    seen = set()
    if body.table_count:
        await db.tables.insert_many([{"id": new_id(), "restaurant_id": doc["id"], "number": str(n), "created_at": iso()}
                                     for n in range(1, body.table_count + 1)])
    for i, c in enumerate(body.categories):
        name = c.name.strip()
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        await db.categories.insert_one({"id": new_id(), "restaurant_id": doc["id"], "name": name, "kind": c.kind,
                                        "sort_order": i, "created_at": iso()})
    r = await get_restaurant_or_404(doc["id"])
    return {"restaurant": r, "credentials": {"restaurant_code": doc["code"], "password": password}}


@api.get("/admin/restaurants/{rid}")
async def get_restaurant(rid: str, p=Depends(require_admin)):
    return await get_restaurant_or_404(rid)


@api.put("/admin/restaurants/{rid}")
async def update_restaurant(rid: str, body: RestaurantUpdate, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    if "currency" in changes:
        changes["currency"] = changes["currency"].upper()
    changes["updated_at"] = iso()
    await db.restaurants.update_one({"id": rid}, {"$set": changes})
    if changes.get("status") in ("inactive", "suspended"):
        await hub.kick(rid)
    return await get_restaurant_or_404(rid)


class DeleteRestaurantIn(BaseModel):
    restaurant_code: str


@api.post("/admin/restaurants/{rid}/delete")
async def delete_restaurant(rid: str, body: DeleteRestaurantIn, p=Depends(require_admin)):
    r = await get_restaurant_or_404(rid)
    if body.restaurant_code.strip() != r["code"]:
        raise HTTPException(400, "Restaurant ID does not match. Nothing was deleted.")
    await hub.kick(rid)
    for coll in ("categories", "menu_items", "tables", "devices", "requests", "waiters"):
        await db[coll].delete_many({"restaurant_id": rid})
    await db.restaurants.delete_one({"id": rid})
    return {"ok": True}


@api.post("/admin/restaurants/{rid}/reset-password")
async def reset_password(rid: str, p=Depends(require_admin)):
    r = await get_restaurant_or_404(rid)
    password = gen_password()
    await db.restaurants.update_one({"id": rid}, {"$set": {"password_hash": hash_pw(password), "password_enc": enc_pw(password), "updated_at": iso()},
                                                  "$inc": {"password_version": 1}})
    await hub.kick(rid, role="restaurant")
    return {"restaurant_code": r["code"], "password": password}


# ---------- Admin: menu ----------
@api.get("/admin/restaurants/{rid}/menu")
async def admin_menu(rid: str, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    return await load_menu(rid, only_available=False)


async def load_menu(rid: str, only_available: bool):
    cats = await db.categories.find({"restaurant_id": rid}, NO_ID).sort([("sort_order", 1), ("created_at", 1)]).to_list(500)
    q = {"restaurant_id": rid}
    if only_available:
        q["available"] = True
    items = await db.menu_items.find(q, NO_ID).sort([("sort_order", 1), ("created_at", 1)]).to_list(5000)
    return {"categories": cats, "items": items}


@api.post("/admin/restaurants/{rid}/categories")
async def create_category(rid: str, body: CategoryIn, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    doc = {**body.model_dump(), "id": new_id(), "restaurant_id": rid, "created_at": iso()}
    if "sort_order" not in body.model_fields_set:
        last = await db.categories.find_one({"restaurant_id": rid}, sort=[("sort_order", -1)])
        doc["sort_order"] = (last.get("sort_order", 0) + 1) if last else 0
    await db.categories.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/categories/{cid}")
async def update_category(cid: str, body: CategoryIn, p=Depends(require_admin)):
    res = await db.categories.update_one({"id": cid}, {"$set": body.model_dump()})
    if not res.matched_count:
        raise HTTPException(404, "Category not found")
    return await db.categories.find_one({"id": cid}, NO_ID)


@api.delete("/admin/categories/{cid}")
async def delete_category(cid: str, p=Depends(require_admin)):
    res = await db.categories.delete_one({"id": cid})
    if not res.deleted_count:
        raise HTTPException(404, "Category not found")
    await db.menu_items.delete_many({"category_id": cid})
    return {"ok": True}


async def check_category(rid: str, cid: str):
    if not await db.categories.find_one({"id": cid, "restaurant_id": rid}):
        raise HTTPException(400, "Category does not belong to this restaurant")


@api.post("/admin/restaurants/{rid}/items")
async def create_item(rid: str, body: ItemIn, p=Depends(require_admin)):
    await check_category(rid, body.category_id)
    doc = {**body.model_dump(), "id": new_id(), "restaurant_id": rid, "created_at": iso()}
    await db.menu_items.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/items/{iid}")
async def update_item(iid: str, body: ItemIn, p=Depends(require_admin)):
    item = await db.menu_items.find_one({"id": iid})
    if not item:
        raise HTTPException(404, "Item not found")
    await check_category(item["restaurant_id"], body.category_id)
    await db.menu_items.update_one({"id": iid}, {"$set": body.model_dump()})
    return await db.menu_items.find_one({"id": iid}, NO_ID)


@api.delete("/admin/items/{iid}")
async def delete_item(iid: str, p=Depends(require_admin)):
    res = await db.menu_items.delete_one({"id": iid})
    if not res.deleted_count:
        raise HTTPException(404, "Item not found")
    return {"ok": True}


# ---------- Admin: tables & devices ----------
def device_view(d: dict, include_code: bool) -> dict:
    out = {k: d.get(k) for k in ("id", "restaurant_id", "kind", "table_id", "label", "status", "paired",
                                  "paired_at", "last_seen", "created_at")}
    out["online"] = is_online(d.get("last_seen")) and d.get("paired", False)
    if include_code:
        out["pair_code"] = d.get("pair_code")
    return out


async def tables_and_devices(rid: str, include_code: bool):
    tables = await db.tables.find({"restaurant_id": rid}, NO_ID).to_list(2000)
    tables.sort(key=lambda t: (len(t["number"]), t["number"]))
    devices = await db.devices.find({"restaurant_id": rid}, NO_ID).sort("created_at", 1).to_list(2000)
    return {"tables": tables, "devices": [device_view(d, include_code) for d in devices]}


@api.get("/admin/restaurants/{rid}/setup")
async def admin_setup(rid: str, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    return await tables_and_devices(rid, include_code=True)


@api.post("/admin/restaurants/{rid}/tables")
async def create_tables(rid: str, body: TablesIn, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    existing = {t["number"] async for t in db.tables.find({"restaurant_id": rid}, {"number": 1})}
    created = []
    for n in body.numbers:
        n = n.strip()
        if not n or n in existing:
            continue
        existing.add(n)
        doc = {"id": new_id(), "restaurant_id": rid, "number": n, "created_at": iso()}
        await db.tables.insert_one(doc)
        created.append(n)
    return {"created": created}


@api.delete("/admin/tables/{tid}")
async def delete_table(tid: str, p=Depends(require_admin)):
    if await db.devices.find_one({"table_id": tid}):
        raise HTTPException(400, "Remove or reassign the iPad on this table first.")
    res = await db.tables.delete_one({"id": tid})
    if not res.deleted_count:
        raise HTTPException(404, "Table not found")
    return {"ok": True}


async def check_table(rid: str, table_id: Optional[str], exclude_device: Optional[str] = None):
    if not table_id or not await db.tables.find_one({"id": table_id, "restaurant_id": rid}):
        raise HTTPException(400, "Choose a table of this restaurant for the customer iPad.")
    q = {"table_id": table_id}
    if exclude_device:
        q["id"] = {"$ne": exclude_device}
    if await db.devices.find_one(q):
        raise HTTPException(400, "This table already has an iPad assigned.")


async def unique_pair_code() -> str:
    while True:
        c = gen_pair_code()
        if not await db.devices.find_one({"pair_code": c}):
            return c


@api.post("/admin/restaurants/{rid}/devices")
async def create_device(rid: str, body: DeviceIn, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    if body.kind == "customer":
        await check_table(rid, body.table_id)
    doc = {"id": new_id(), "restaurant_id": rid, "kind": body.kind,
           "table_id": body.table_id if body.kind == "customer" else None,
           "label": body.label or ("Staff iPad" if body.kind == "staff" else "Table iPad"),
           "status": "active", "paired": False, "pair_code": await unique_pair_code(), "token_version": 0,
           "last_seen": None, "created_at": iso()}
    await db.devices.insert_one(doc)
    return device_view(doc, True)


@api.put("/admin/devices/{did}")
async def update_device(did: str, body: DeviceUpdate, p=Depends(require_admin)):
    d = await db.devices.find_one({"id": did}, NO_ID)
    if not d:
        raise HTTPException(404, "Device not found")
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    if "table_id" in changes and d["kind"] == "customer":
        await check_table(d["restaurant_id"], changes["table_id"], exclude_device=did)
    elif "table_id" in changes:
        changes.pop("table_id")
    if changes:
        await db.devices.update_one({"id": did}, {"$set": changes})
        await hub.kick(d["restaurant_id"], device_id=did)
    return device_view(await db.devices.find_one({"id": did}, NO_ID), True)


@api.post("/admin/devices/{did}/new-code")
async def regenerate_code(did: str, p=Depends(require_admin)):
    res = await db.devices.update_one({"id": did}, {"$set": {"pair_code": await unique_pair_code(), "paired": False,
                                                            "last_seen": None}, "$inc": {"token_version": 1}})
    if not res.matched_count:
        raise HTTPException(404, "Device not found")
    d = await db.devices.find_one({"id": did}, NO_ID)
    await hub.kick(d["restaurant_id"], device_id=did)
    return device_view(d, True)


@api.delete("/admin/devices/{did}")
async def delete_device(did: str, p=Depends(require_admin)):
    d = await db.devices.find_one({"id": did})
    if not d:
        raise HTTPException(404, "Device not found")
    await db.devices.delete_one({"id": did})
    await hub.kick(d["restaurant_id"], device_id=did)
    return {"ok": True}


# ---------- Restaurant staff (dashboard + staff iPad) ----------
@api.get("/staff/overview")
async def staff_overview(p=Depends(require_staff)):
    rid = p["restaurant_id"]
    r = await db.restaurants.find_one({"id": rid}, RESTAURANT_PUBLIC)
    return {"restaurant": r, "menu": await load_menu(rid, only_available=False),
            "waiters": await db.waiters.find({"restaurant_id": rid}, NO_ID).sort("created_at", 1).to_list(200),
            **(await tables_and_devices(rid, include_code=False))}


class WaiterIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    table_ids: List[str] = Field(default=[], max_length=500)


async def save_waiter(rid: str, wid: str, body: WaiterIn):
    if not body.name.strip():
        raise HTTPException(422, "Enter the waiter's name")
    valid = {t["id"] for t in await db.tables.find({"restaurant_id": rid, "id": {"$in": body.table_ids}}, {"id": 1}).to_list(500)}
    tids = [t for t in dict.fromkeys(body.table_ids) if t in valid]
    await db.waiters.update_many({"restaurant_id": rid, "id": {"$ne": wid}, "table_ids": {"$in": tids}},
                                 {"$pull": {"table_ids": {"$in": tids}}, "$set": {"updated_at": iso()}})
    await db.waiters.update_one({"id": wid, "restaurant_id": rid},
                                {"$set": {"name": body.name.strip(), "table_ids": tids, "updated_at": iso()},
                                 "$setOnInsert": {"created_at": iso()}}, upsert=True)
    await hub.broadcast(rid, {"type": "waiters.updated"}, "*")
    return await db.waiters.find_one({"id": wid}, NO_ID)


@api.post("/staff/waiters")
async def create_waiter(body: WaiterIn, p=Depends(require_staff)):
    return await save_waiter(p["restaurant_id"], new_id(), body)


@api.put("/staff/waiters/{wid}")
async def update_waiter(wid: str, body: WaiterIn, p=Depends(require_staff)):
    if not await db.waiters.find_one({"id": wid, "restaurant_id": p["restaurant_id"]}):
        raise HTTPException(404, "Waiter not found")
    return await save_waiter(p["restaurant_id"], wid, body)


@api.delete("/staff/waiters/{wid}")
async def delete_waiter(wid: str, p=Depends(require_staff)):
    res = await db.waiters.delete_one({"id": wid, "restaurant_id": p["restaurant_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Waiter not found")
    await hub.broadcast(p["restaurant_id"], {"type": "waiters.updated"}, "*")
    return {"ok": True}


@api.get("/staff/requests")
async def staff_requests(scope: Literal["open", "completed", "cancelled", "all"] = "open",
                         table_id: Optional[str] = None, category: Optional[str] = None,
                         p=Depends(require_staff)):
    q = {"restaurant_id": p["restaurant_id"]}
    if scope == "open":
        q["status"] = {"$in": OPEN_STATUSES}
    elif scope != "all":
        q["status"] = scope
    if table_id:
        q["table_id"] = table_id
    if category:
        q["category"] = category
    sort_dir = 1 if scope == "open" else -1
    return await db.requests.find(q, NO_ID).sort("created_at", sort_dir).to_list(300)


class VerifyCodeIn(BaseModel):
    restaurant_code: str


@api.post("/staff/verify-code")
async def verify_code(body: VerifyCodeIn, request: Request, p=Depends(require_staff)):
    key = f"verify:{p['restaurant_id']}:{client_ip(request)}"
    await check_lockout(key)
    r = await db.restaurants.find_one({"id": p["restaurant_id"]}, {"code": 1})
    if body.restaurant_code.strip() != r["code"]:
        await record_fail(key)
        raise HTTPException(400, "Incorrect Restaurant ID")
    return {"ok": True}


class SoldOutIn(BaseModel):
    sold_out: bool


@api.patch("/staff/items/{iid}")
async def set_sold_out(iid: str, body: SoldOutIn, p=Depends(require_staff)):
    res = await db.menu_items.update_one({"id": iid, "restaurant_id": p["restaurant_id"]}, {"$set": {"sold_out": body.sold_out}})
    if not res.matched_count:
        raise HTTPException(404, "Item not found")
    item = await db.menu_items.find_one({"id": iid}, NO_ID)
    await hub.broadcast(p["restaurant_id"], {"type": "menu.updated", "item": item}, "*")
    return item


@api.post("/staff/items/all-available")
async def mark_all_available(p=Depends(require_staff)):
    rid = p["restaurant_id"]
    items = await db.menu_items.find({"restaurant_id": rid, "sold_out": True}, NO_ID).to_list(500)
    if items:
        await db.menu_items.update_many({"restaurant_id": rid, "sold_out": True}, {"$set": {"sold_out": False}})
        for item in items:
            await hub.broadcast(rid, {"type": "menu.updated", "item": {**item, "sold_out": False}}, "*")
    return {"updated": len(items)}



@api.patch("/staff/requests/{req_id}")
async def update_request_status(req_id: str, body: StatusIn, p=Depends(require_staff)):
    req = await db.requests.find_one({"id": req_id, "restaurant_id": p["restaurant_id"]}, NO_ID)
    if not req:
        raise HTTPException(404, "Request not found")
    if req["status"] in ("completed", "cancelled"):
        raise HTTPException(400, "This request is already closed.")
    t = iso()
    await db.requests.update_one({"id": req_id}, {"$set": {"status": body.status, "updated_at": t},
                                                  "$push": {"history": {"status": body.status, "at": t}}})
    req = await db.requests.find_one({"id": req_id}, NO_ID)
    await hub.broadcast(req["restaurant_id"], {"type": "request.updated", "request": req}, req["table_id"])
    return req


# ---------- Devices (customer + staff iPad) ----------
@api.get("/device/me")
async def device_me(p=Depends(get_principal)):
    if p["role"] != "device":
        raise HTTPException(403, "Device only")
    d = p["device"]
    r = await db.restaurants.find_one({"id": d["restaurant_id"]}, RESTAURANT_PUBLIC)
    out = {"kind": d["kind"], "device_id": d["id"], "label": d["label"], "restaurant": r}
    if d["kind"] == "customer":
        out["table"] = await db.tables.find_one({"id": d["table_id"]}, NO_ID)
        out["menu"] = await load_menu(d["restaurant_id"], only_available=True)
    return out


@api.post("/device/heartbeat")
async def heartbeat(p=Depends(get_principal)):
    return {"ok": True}


REQUEST_LABELS = {"container": "Takeout container", "water": "Water", "condiments": "Condiments", "napkins": "Napkins", "cutlery": "Cutlery",
                  "waiter": "Call waiter", "bill": "Bill requested", "custom": "Custom request"}


@api.post("/device/requests")
async def create_request(body: ServiceRequestIn, p=Depends(require_customer)):
    d = p["device"]
    table = await db.tables.find_one({"id": d["table_id"]}, NO_ID)
    if not table:
        raise HTTPException(400, "This iPad is not assigned to a table.")
    return await insert_request(d["restaurant_id"], table, d["id"], body, "table")


class StaffRequestIn(ServiceRequestIn):
    table_id: str


@api.post("/staff/requests")
async def staff_create_request(body: StaffRequestIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    table = await db.tables.find_one({"id": body.table_id, "restaurant_id": rid}, NO_ID)
    if not table:
        raise HTTPException(400, "Choose a table of this restaurant.")
    return await insert_request(rid, table, p.get("device", {}).get("id"), body, "staff")


async def insert_request(rid: str, table: dict, device_id, body: ServiceRequestIn, source: str):
    lines, category = [], body.type
    if body.type == "order":
        if not body.items:
            raise HTTPException(400, "Add at least one item.")
        ids = [i.item_id for i in body.items]
        menu = {m["id"]: m async for m in db.menu_items.find({"id": {"$in": ids}, "restaurant_id": rid, "available": True})}
        cats = {c["id"]: c["kind"] async for c in db.categories.find({"restaurant_id": rid})}
        for line in body.items:
            m = menu.get(line.item_id)
            if not m:
                raise HTTPException(400, "One of the items is no longer available.")
            if m.get("sold_out"):
                raise HTTPException(400, f"Sorry, {m['name']} is sold out.")
            lines.append({"item_id": m["id"], "name": m["name"], "price": m["price"], "quantity": line.quantity,
                          "kind": cats.get(m["category_id"], "food")})
        category = "food" if any(li["kind"] in ("food", "kids") for li in lines) else "drinks"
        title = ", ".join(f"{li['quantity']}× {li['name']}" for li in lines)
    elif body.type == "custom":
        if not body.details.strip():
            raise HTTPException(400, "Please describe your request.")
        title = body.details.strip()
    else:
        title = REQUEST_LABELS[body.type] + (f" — {body.details.strip()}" if body.details.strip() else "")
    t = iso()
    waiter = await db.waiters.find_one({"restaurant_id": rid, "table_ids": table["id"]}, {"name": 1})
    doc = {"id": new_id(), "restaurant_id": rid, "table_id": table["id"], "table_number": table["number"],
           "waiter_name": waiter["name"] if waiter else "",
           "device_id": device_id, "source": source, "type": body.type, "category": category, "title": title, "items": lines,
           "details": body.details.strip(), "note": body.note.strip(), "status": "pending",
           "created_at": t, "updated_at": t, "history": [{"status": "pending", "at": t}]}
    await db.requests.insert_one(doc)
    doc.pop("_id", None)
    await hub.broadcast(rid, {"type": "request.created", "request": doc}, table["id"])
    return doc


@api.get("/device/requests")
async def my_table_requests(p=Depends(require_customer)):
    d = p["device"]
    since = iso(now() - timedelta(hours=4))
    return await db.requests.find({"restaurant_id": d["restaurant_id"], "table_id": d["table_id"],
                                   "created_at": {"$gte": since}}, NO_ID).sort("created_at", -1).to_list(50)


@api.get("/")
async def root():
    return {"service": "tableside", "ok": True}


# ---------- WebSocket ----------
@app.websocket("/api/ws")
async def ws_endpoint(ws: WebSocket, token: str = ""):
    try:
        p = await principal_from_token(token)
    except HTTPException:
        await ws.close(code=4401)
        return
    if p["role"] == "admin":
        await ws.close(code=4403)
        return
    await ws.accept()
    rid = p["restaurant_id"]
    hub.add(rid, ws, p["scope"], p["role"], p.get("device", {}).get("id"))
    try:
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                if p["role"] == "device":
                    await db.devices.update_one({"id": p["device"]["id"]}, {"$set": {"last_seen": iso()}})
                await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.info(f"ws closed: {e}")
    finally:
        hub.remove(rid, ws)


# ---------- Startup / seed ----------
async def seed_admin():
    email = os.environ["ADMIN_EMAIL"].strip().lower()
    if not await db.admins.find_one({"email": email}):
        await db.admins.insert_one({"id": new_id(), "email": email, "name": "Platform Owner",
                                    "password_hash": hash_pw(os.environ["ADMIN_PASSWORD"]), "created_at": iso()})


async def seed_demo():
    if await db.meta.find_one({"_id": "demo_seed"}) or await db.restaurants.count_documents({}) > 0:
        return
    rid = new_id()
    await db.restaurants.insert_one({
        "id": rid, "code": "100001", "name": "Maison Demo (sample)", "tagline": "Seasonal kitchen & bar",
        "address": "[Sample address]", "phone": "", "contact_email": "", "currency": "EUR",
        "brand_color": "#B4532A", "logo_url": "", "status": "active",
        "password_hash": hash_pw(os.environ["DEMO_RESTAURANT_PASSWORD"]), "password_version": 1,
        "created_at": iso(), "updated_at": iso()})
    cats = [("Starters", "food"), ("Mains", "food"), ("Desserts", "food"), ("Kids", "kids"), ("Cocktails", "drink"), ("Soft drinks", "drink")]
    cat_ids = {}
    for i, (name, kind) in enumerate(cats):
        cat_ids[name] = new_id()
        await db.categories.insert_one({"id": cat_ids[name], "restaurant_id": rid, "name": name, "kind": kind,
                                        "sort_order": i, "created_at": iso()})
    items = [
        ("Starters", "Garden plate", "Charred greens, hazelnut, black garlic", 12.5, "/seed/starter.jpg"),
        ("Starters", "Market crudo", "Daily catch, citrus, herb oil", 14.0, "/seed/dish1.jpg"),
        ("Mains", "Sea bass", "Crisp skin, fennel, beurre blanc", 26.0, "/seed/fish.jpg"),
        ("Mains", "Aged sirloin", "Pommes purée, jus, glazed carrot", 32.0, "/seed/steak.jpg"),
        ("Mains", "House burger", "Brioche, aged cheddar, fries", 18.5, "/seed/burger.jpg"),
        ("Desserts", "Hazelnut choux", "Praline cream, sea salt", 9.0, "/seed/pastry.jpg"),
        ("Kids", "Mini cheeseburger", "With fries and ketchup", 9.5, ""),
        ("Kids", "Buttered pasta", "Penne, butter, parmesan", 8.0, ""),
        ("Cocktails", "Smoked Negroni", "Gin, vermouth, bitter, orange", 13.0, "/seed/negroni.jpg"),
        ("Cocktails", "Dry Martini", "Gin, dry vermouth, olive", 12.0, "/seed/martini.jpg"),
        ("Cocktails", "Strawberry spritz", "Aperitivo, strawberry, soda", 11.0, "/seed/pink.jpg"),
        ("Soft drinks", "House iced tea", "Black tea, peach, mint", 5.0, "/seed/spritz.jpg"),
    ]
    for i, (cat, name, desc, price, img) in enumerate(items):
        await db.menu_items.insert_one({"id": new_id(), "restaurant_id": rid, "category_id": cat_ids[cat], "name": name,
                                        "description": desc, "price": price, "image_url": img, "available": True,
                                        "sort_order": i, "created_at": iso()})
    table_ids = []
    for n in range(1, 9):
        tid = new_id()
        table_ids.append(tid)
        await db.tables.insert_one({"id": tid, "restaurant_id": rid, "number": str(n), "created_at": iso()})
    for kind, tid, label in [("customer", table_ids[0], "Table 1 iPad"), ("customer", table_ids[1], "Table 2 iPad"),
                             ("staff", None, "Staff iPad")]:
        await db.devices.insert_one({"id": new_id(), "restaurant_id": rid, "kind": kind, "table_id": tid, "label": label,
                                     "status": "active", "paired": False, "pair_code": await unique_pair_code(),
                                     "token_version": 0, "last_seen": None, "created_at": iso()})
    await db.meta.insert_one({"_id": "demo_seed", "at": iso()})


@app.on_event("startup")
async def startup():
    await db.restaurants.create_index("code", unique=True)
    await db.restaurants.create_index("id", unique=True)
    for coll in ("categories", "menu_items", "tables", "devices"):
        await db[coll].create_index("id", unique=True)
        await db[coll].create_index("restaurant_id")
    await db.devices.create_index("pair_code")
    await db.requests.create_index([("restaurant_id", 1), ("status", 1), ("created_at", 1)])
    await db.requests.create_index([("restaurant_id", 1), ("table_id", 1), ("created_at", -1)])
    await db.categories.update_many({"kind": "food", "name": {"$regex": "^kids( menu)?$", "$options": "i"}}, {"$set": {"kind": "kids"}})
    await db.login_attempts.create_index([("identifier", 1), ("at", 1)])
    await db.files.create_index("storage_path")
    await seed_admin()
    await seed_demo()
    demo = await db.restaurants.find_one({"code": "100001", "password_enc": {"$exists": False}})
    if demo and verify_pw(os.environ["DEMO_RESTAURANT_PASSWORD"], demo["password_hash"]):
        await db.restaurants.update_one({"id": demo["id"]}, {"$set": {"password_enc": enc_pw(os.environ["DEMO_RESTAURANT_PASSWORD"])}})
    try:
        await asyncio.to_thread(init_storage)
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])


@app.on_event("shutdown")
async def shutdown():
    client.close()
