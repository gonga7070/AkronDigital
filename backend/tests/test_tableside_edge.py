# Tableside edge cases: availability hiding, WS session revocation, input validation, cross-tenant admin ops
import os
import json
import asyncio
import requests
import websockets
import pytest
from pymongo import MongoClient
from test_tableside_api import API, WS_URL, OWNER, h, mk_restaurant, setup_restaurant, STATE


@pytest.fixture(scope="module")
def admin():
    r = requests.post(f"{API}/auth/admin/login", json=OWNER)
    assert r.status_code == 200
    return r.json()["token"]


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    db = mc[os.environ.get("DB_NAME", "test_database")]
    for rid in STATE["restaurants"]:
        for coll in ("categories", "menu_items", "tables", "devices", "requests"):
            db[coll].delete_many({"restaurant_id": rid})
        db.restaurants.delete_one({"id": rid})


# Unavailable items hidden from customer and cannot be ordered
def test_unavailable_hidden(admin):
    S = setup_restaurant(admin, "TEST_Avail")
    it = S["item"]
    r = requests.put(f"{API}/admin/items/{it['id']}", headers=h(admin),
                     json={"category_id": it["category_id"], "name": it["name"], "price": it["price"], "available": False})
    assert r.status_code == 200
    me = requests.get(f"{API}/device/me", headers=h(S["toks"]["c1"])).json()
    assert it["id"] not in [i["id"] for i in me["menu"]["items"]]
    o = requests.post(f"{API}/device/requests", headers=h(S["toks"]["c1"]),
                      json={"type": "order", "items": [{"item_id": it["id"], "quantity": 1}]})
    assert o.status_code == 400


# Item cannot be moved into another restaurant's category
def test_item_cross_category(admin):
    A = setup_restaurant(admin, "TEST_XcatA")
    B = setup_restaurant(admin, "TEST_XcatB")
    r = requests.put(f"{API}/admin/items/{A['item']['id']}", headers=h(admin),
                     json={"category_id": B["item"]["category_id"], "name": "x", "price": 1})
    assert r.status_code == 400


# Staff iPad cannot create customer requests; customer cannot pair-hop; quantity validation
def test_role_and_validation(admin):
    S = setup_restaurant(admin, "TEST_Roles")
    assert requests.post(f"{API}/device/requests", headers=h(S["toks"]["staff"]), json={"type": "water"}).status_code == 403
    assert requests.post(f"{API}/device/requests", headers=h(S["rtok"]), json={"type": "water"}).status_code == 403
    assert requests.post(f"{API}/device/requests", headers=h(S["toks"]["c1"]),
                         json={"type": "order", "items": [{"item_id": S["item"]["id"], "quantity": 0}]}).status_code == 422
    assert requests.post(f"{API}/device/requests", headers=h(S["toks"]["c1"]), json={"type": "hack"}).status_code == 422
    assert requests.get(f"{API}/admin/restaurants", headers=h(S["toks"]["staff"])).status_code == 403
    assert requests.get(f"{API}/staff/requests", headers=h(S["rtok"]), params={"scope": "bogus"}).status_code == 422


# Open WebSocket keeps receiving after restaurant password reset / suspension (session revocation)
def test_ws_revocation_after_reset(admin):
    S = setup_restaurant(admin, "TEST_WsRevoke")

    async def go():
        async with websockets.connect(f"{WS_URL}?token={S['rtok']}") as ws:
            await asyncio.sleep(0.5)
            await asyncio.to_thread(requests.post, f"{API}/admin/restaurants/{S['rid']}/reset-password", headers=h(admin))
            await asyncio.to_thread(requests.post, f"{API}/device/requests", headers=h(S["toks"]["c1"]), json={"type": "water"})
            try:
                while True:
                    m = json.loads(await asyncio.wait_for(ws.recv(), 3))
                    if m.get("type") == "request.created":
                        return True
            except Exception:
                return False

    leaked = asyncio.run(go())
    assert not leaked, "Revoked restaurant session's open WebSocket still receives request events"
