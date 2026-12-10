# Tableside multi-restaurant API regression tests: auth, admin CRUD, devices/pairing, requests, WS, isolation
import os
import io
import json
import asyncio
import pytest
import requests
import websockets
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip()
BASE_URL = BASE_URL.rstrip("/")
API = BASE_URL + "/api"
WS_URL = BASE_URL.replace("https://", "wss://").replace("http://", "ws://") + "/api/ws"

OWNER = {"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}
DEMO = {"restaurant_code": "100001", "password": "demo-bistro-2026"}

STATE = {"restaurants": []}

PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")


def h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="class")
def admin():
    r = requests.post(f"{API}/auth/admin/login", json=OWNER)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="class", autouse=True)
def cleanup():
    yield
    # No delete-restaurant API exists -> remove only the restaurants (and children) this run created, by id
    mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    db = mc[os.environ.get("DB_NAME", "test_database")]
    for rid in STATE["restaurants"]:
        for coll in ("categories", "menu_items", "tables", "devices", "requests"):
            db[coll].delete_many({"restaurant_id": rid})
        db.restaurants.delete_one({"id": rid})


def mk_restaurant(admin, name):
    r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": name, "currency": "usd"})
    assert r.status_code == 200, r.text
    d = r.json()
    STATE["restaurants"].append(d["restaurant"]["id"])
    return d


def setup_restaurant(admin, name):
    d = mk_restaurant(admin, name)
    rid = d["restaurant"]["id"]
    cat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin),
                        json={"name": "Mains", "kind": "food"}).json()
    dcat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin),
                         json={"name": "Drinks", "kind": "drink"}).json()
    item = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin),
                         json={"category_id": cat["id"], "name": "TEST_Burger", "price": 10.5}).json()
    drink = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin),
                          json={"category_id": dcat["id"], "name": "TEST_Cola", "price": 3}).json()
    r = requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["1", "2"]})
    assert r.json()["created"] == ["1", "2"]
    setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()
    t = {x["number"]: x["id"] for x in setup["tables"]}
    c1 = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin),
                       json={"kind": "customer", "table_id": t["1"], "label": "T1"}).json()
    c2 = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin),
                       json={"kind": "customer", "table_id": t["2"], "label": "T2"}).json()
    st = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "staff"}).json()
    toks = {}
    for k, dev in (("c1", c1), ("c2", c2), ("staff", st)):
        p = requests.post(f"{API}/devices/pair", json={"code": dev["pair_code"].lower()})
        assert p.status_code == 200, p.text
        toks[k] = p.json()["token"]
    login = requests.post(f"{API}/auth/restaurant/login",
                          json={"restaurant_code": d["credentials"]["restaurant_code"],
                                "password": d["credentials"]["password"]})
    assert login.status_code == 200
    return {"rid": rid, "creds": d["credentials"], "cat": cat, "item": item, "drink": drink, "tables": t,
            "devices": {"c1": c1, "c2": c2, "staff": st}, "toks": toks, "rtok": login.json()["token"]}


class TestTableside:
    # --- Auth ---
    def test_admin_login_bad(self):
        r = requests.post(f"{API}/auth/admin/login", json={"email": OWNER["email"], "password": "nope"})
        assert r.status_code == 401

    def test_demo_restaurant_listed(self, admin):
        r = requests.get(f"{API}/admin/restaurants", headers=h(admin))
        assert r.status_code == 200
        demo = [x for x in r.json() if x["code"] == "100001"]
        assert demo and demo[0]["name"] == "Maison Demo (sample)"
        assert "password_hash" not in demo[0] and "_id" not in demo[0]
        s = requests.get(f"{API}/admin/stats", headers=h(admin)).json()
        assert s["restaurants"] >= 1

    def test_demo_restaurant_login(self):
        r = requests.post(f"{API}/auth/restaurant/login", json=DEMO)
        assert r.status_code == 200 and r.json()["restaurant"]["code"] == "100001"

    # --- Restaurant CRUD + status + reset ---
    def test_restaurant_lifecycle(self, admin):
        d = mk_restaurant(admin, "TEST_Lifecycle")
        rid, creds = d["restaurant"]["id"], d["credentials"]
        assert d["restaurant"]["currency"] == "USD" and len(creds["restaurant_code"]) == 6
        u = requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"tagline": "TEST_tag", "phone": "555"})
        assert u.status_code == 200 and u.json()["tagline"] == "TEST_tag"
        assert requests.get(f"{API}/admin/restaurants/{rid}", headers=h(admin)).json()["phone"] == "555"
        login = requests.post(f"{API}/auth/restaurant/login", json=creds)
        assert login.status_code == 200
        rtok = login.json()["token"]
        # restaurant token blocked from admin
        for path in ("/admin/restaurants", "/admin/stats", f"/admin/restaurants/{rid}/setup"):
            assert requests.get(f"{API}{path}", headers=h(rtok)).status_code == 403
        # suspend
        requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"status": "suspended"})
        assert requests.post(f"{API}/auth/restaurant/login", json=creds).status_code == 403
        assert requests.get(f"{API}/staff/overview", headers=h(rtok)).status_code == 403
        requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"status": "active"})
        assert requests.get(f"{API}/staff/overview", headers=h(rtok)).status_code == 200
        # reset password
        rp = requests.post(f"{API}/admin/restaurants/{rid}/reset-password", headers=h(admin))
        assert rp.status_code == 200
        newpw = rp.json()["password"]
        assert requests.post(f"{API}/auth/restaurant/login", json=creds).status_code == 401
        assert requests.get(f"{API}/staff/overview", headers=h(rtok)).status_code == 401  # old session invalid
        assert requests.post(f"{API}/auth/restaurant/login",
                             json={"restaurant_code": creds["restaurant_code"], "password": newpw}).status_code == 200

    def test_invalid_status_rejected(self, admin):
        r = requests.get(f"{API}/admin/restaurants", headers=h(admin)).json()
        rid = r[0]["id"]
        assert requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"status": "bogus"}).status_code == 422

    # --- Menu ---
    def test_menu_crud_and_upload(self, admin):
        d = mk_restaurant(admin, "TEST_Menu")
        rid = d["restaurant"]["id"]
        up = requests.post(f"{API}/admin/upload", headers=h(admin), files={"file": ("x.png", io.BytesIO(PNG), "image/png")})
        assert up.status_code == 200, up.text
        url = up.json()["url"]
        f = requests.get(BASE_URL + url)
        assert f.status_code == 200 and f.headers["content-type"].startswith("image/png")
        bad = requests.post(f"{API}/admin/upload", headers=h(admin), files={"file": ("x.txt", b"hi", "text/plain")})
        assert bad.status_code == 400
        cat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin), json={"name": "Starters", "kind": "food"})
        assert cat.status_code == 200
        cid = cat.json()["id"]
        assert requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin),
                             json={"name": "X", "kind": "dessert"}).status_code == 422
        it = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin),
                           json={"category_id": cid, "name": "TEST_Soup", "price": 7.5, "description": "d", "image_url": url})
        assert it.status_code == 200
        iid = it.json()["id"]
        assert requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin),
                             json={"category_id": cid, "name": "neg", "price": -1}).status_code == 422
        e = requests.put(f"{API}/admin/items/{iid}", headers=h(admin),
                         json={"category_id": cid, "name": "TEST_Soup2", "price": 8, "available": False})
        assert e.status_code == 200 and e.json()["available"] is False and e.json()["name"] == "TEST_Soup2"
        m = requests.get(f"{API}/admin/restaurants/{rid}/menu", headers=h(admin)).json()
        assert m["items"][0]["price"] == 8
        rn = requests.put(f"{API}/admin/categories/{cid}", headers=h(admin), json={"name": "Soups", "kind": "food"})
        assert rn.json()["name"] == "Soups"
        assert requests.delete(f"{API}/admin/items/{iid}", headers=h(admin)).status_code == 200
        assert requests.delete(f"{API}/admin/items/{iid}", headers=h(admin)).status_code == 404
        assert requests.delete(f"{API}/admin/categories/{cid}", headers=h(admin)).status_code == 200
        m = requests.get(f"{API}/admin/restaurants/{rid}/menu", headers=h(admin)).json()
        assert m["categories"] == [] and m["items"] == []

    # --- Tables / devices / pairing ---
    def test_devices_pairing_rules(self, admin):
        S = setup_restaurant(admin, "TEST_Devices")
        rid, t = S["rid"], S["tables"]
        # one iPad per table
        dup = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin),
                            json={"kind": "customer", "table_id": t["1"]})
        assert dup.status_code == 400
        # duplicate tables skipped
        assert requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin),
                             json={"numbers": ["1", "3"]}).json()["created"] == ["3"]
        # code single use
        assert requests.post(f"{API}/devices/pair", json={"code": S["devices"]["c1"]["pair_code"]}).status_code == 404
        me = requests.get(f"{API}/device/me", headers=h(S["toks"]["c1"])).json()
        assert me["kind"] == "customer" and me["table"]["number"] == "1" and len(me["menu"]["items"]) == 2
        setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()
        c1 = [d for d in setup["devices"] if d["id"] == S["devices"]["c1"]["id"]][0]
        assert c1["online"] is True and c1["paired"] is True
        # disable -> 403, enable -> 200
        did = S["devices"]["c1"]["id"]
        requests.put(f"{API}/admin/devices/{did}", headers=h(admin), json={"status": "disabled"})
        assert requests.get(f"{API}/device/me", headers=h(S["toks"]["c1"])).status_code == 403
        requests.put(f"{API}/admin/devices/{did}", headers=h(admin), json={"status": "active"})
        assert requests.get(f"{API}/device/me", headers=h(S["toks"]["c1"])).status_code == 200
        # suspend restaurant blocks devices
        requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"status": "suspended"})
        assert requests.get(f"{API}/device/me", headers=h(S["toks"]["staff"])).status_code == 403
        requests.put(f"{API}/admin/restaurants/{rid}", headers=h(admin), json={"status": "active"})
        # new code invalidates token
        nc = requests.post(f"{API}/admin/devices/{did}/new-code", headers=h(admin))
        assert nc.status_code == 200 and nc.json()["pair_code"] and nc.json()["paired"] is False
        assert requests.get(f"{API}/device/me", headers=h(S["toks"]["c1"])).status_code == 401
        # table with device can't be deleted; delete device then table
        assert requests.delete(f"{API}/admin/tables/{t['1']}", headers=h(admin)).status_code == 400
        assert requests.delete(f"{API}/admin/devices/{did}", headers=h(admin)).status_code == 200
        assert requests.delete(f"{API}/admin/tables/{t['1']}", headers=h(admin)).status_code == 200
        # staff overview never leaks pair codes
        ov = requests.get(f"{API}/staff/overview", headers=h(S["rtok"])).json()
        assert all("pair_code" not in d for d in ov["devices"])

    # --- Requests, statuses, isolation ---
    def test_requests_flow_and_isolation(self, admin):
        A = setup_restaurant(admin, "TEST_IsoA")
        B = setup_restaurant(admin, "TEST_IsoB")
        c1, c2 = A["toks"]["c1"], A["toks"]["c2"]
        o = requests.post(f"{API}/device/requests", headers=h(c1),
                          json={"type": "order", "items": [{"item_id": A["item"]["id"], "quantity": 2}], "note": "no salt"})
        assert o.status_code == 200, o.text
        order = o.json()
        assert order["status"] == "pending" and order["category"] == "food" and order["table_number"] == "1"
        dr = requests.post(f"{API}/device/requests", headers=h(c1),
                           json={"type": "order", "items": [{"item_id": A["drink"]["id"], "quantity": 1}]}).json()
        assert dr["category"] == "drinks"
        for typ in ("water", "napkins", "cutlery", "condiments", "waiter", "bill"):
            r = requests.post(f"{API}/device/requests", headers=h(c1), json={"type": typ})
            assert r.status_code == 200 and r.json()["category"] == typ
        assert requests.post(f"{API}/device/requests", headers=h(c1), json={"type": "custom"}).status_code == 400
        assert requests.post(f"{API}/device/requests", headers=h(c1), json={"type": "custom", "details": "TEST_baby chair"}).status_code == 200
        assert requests.post(f"{API}/device/requests", headers=h(c1), json={"type": "order", "items": []}).status_code == 400
        # cross-restaurant item rejected
        assert requests.post(f"{API}/device/requests", headers=h(c1),
                             json={"type": "order", "items": [{"item_id": B["item"]["id"], "quantity": 1}]}).status_code == 400
        # c2 order
        requests.post(f"{API}/device/requests", headers=h(c2), json={"type": "water"})
        # customer forbidden on staff endpoints
        assert requests.get(f"{API}/staff/requests", headers=h(c1)).status_code == 403
        assert requests.patch(f"{API}/staff/requests/{order['id']}", headers=h(c1), json={"status": "accepted"}).status_code == 403
        # customer sees own table only
        mine = requests.get(f"{API}/device/requests", headers=h(c1)).json()
        assert len(mine) == 9 and all(r["table_id"] == A["tables"]["1"] for r in mine)
        assert all(r["table_id"] == A["tables"]["2"] for r in requests.get(f"{API}/device/requests", headers=h(c2)).json())
        # staff sees all of A; filters
        st = requests.get(f"{API}/staff/requests", headers=h(A["toks"]["staff"])).json()
        assert len(st) == 10
        assert len(requests.get(f"{API}/staff/requests", headers=h(A["rtok"]), params={"table_id": A["tables"]["2"]}).json()) == 1
        assert len(requests.get(f"{API}/staff/requests", headers=h(A["rtok"]), params={"category": "bill"}).json()) == 1
        # isolation: B sees none of A, can't patch A's
        assert requests.get(f"{API}/staff/requests", headers=h(B["rtok"]), params={"scope": "all"}).json() == []
        assert requests.patch(f"{API}/staff/requests/{order['id']}", headers=h(B["rtok"]), json={"status": "accepted"}).status_code == 404
        ovB = requests.get(f"{API}/staff/overview", headers=h(B["rtok"])).json()
        assert {d["id"] for d in ovB["devices"]}.isdisjoint({d["id"] for d in A["devices"].values()})
        # transitions
        for s in ("accepted", "in_progress", "completed"):
            r = requests.patch(f"{API}/staff/requests/{order['id']}", headers=h(A["rtok"]), json={"status": s})
            assert r.status_code == 200 and r.json()["status"] == s
        assert requests.patch(f"{API}/staff/requests/{order['id']}", headers=h(A["rtok"]), json={"status": "accepted"}).status_code == 400
        assert requests.patch(f"{API}/staff/requests/{dr['id']}", headers=h(A["toks"]["staff"]), json={"status": "cancelled"}).json()["status"] == "cancelled"
        comp = requests.get(f"{API}/staff/requests", headers=h(A["rtok"]), params={"scope": "completed"}).json()
        assert [r["id"] for r in comp] == [order["id"]]
        canc = requests.get(f"{API}/staff/requests", headers=h(A["rtok"]), params={"scope": "cancelled"}).json()
        assert [r["id"] for r in canc] == [dr["id"]]
        assert len(requests.get(f"{API}/staff/requests", headers=h(A["rtok"])).json()) == 8
        # WS realtime
        asyncio.run(self._ws_check(A, B))

    async def _ws_check(self, A, B):
        async def recv_until(ws, typ, timeout=6):
            end = asyncio.get_event_loop().time() + timeout
            while True:
                left = end - asyncio.get_event_loop().time()
                if left <= 0:
                    return None
                try:
                    m = json.loads(await asyncio.wait_for(ws.recv(), left))
                except asyncio.TimeoutError:
                    return None
                if m.get("type") == typ:
                    return m

        async with websockets.connect(f"{WS_URL}?token={A['toks']['staff']}") as staff_ws, \
                websockets.connect(f"{WS_URL}?token={A['rtok']}") as rest_ws, \
                websockets.connect(f"{WS_URL}?token={A['toks']['c2']}") as c2_ws, \
                websockets.connect(f"{WS_URL}?token={A['toks']['c1']}") as c1_ws, \
                websockets.connect(f"{WS_URL}?token={B['rtok']}") as b_ws:
            await asyncio.sleep(0.5)
            r = await asyncio.to_thread(requests.post, f"{API}/device/requests", headers=h(A["toks"]["c1"]),
                                        json={"type": "bill"})
            rid = r.json()["id"]
            m1 = await recv_until(staff_ws, "request.created")
            m2 = await recv_until(rest_ws, "request.created")
            m3 = await recv_until(c1_ws, "request.created")
            assert m1 and m1["request"]["id"] == rid, "staff ws missed"
            assert m2 and m2["request"]["id"] == rid, "restaurant ws missed"
            assert m3 and m3["request"]["id"] == rid, "own customer ws missed"
            assert await recv_until(c2_ws, "request.created", 2) is None, "other table leaked"
            assert await recv_until(b_ws, "request.created", 2) is None, "other restaurant leaked"
            await asyncio.to_thread(requests.patch, f"{API}/staff/requests/{rid}", headers=h(A["rtok"]),
                                    json={"status": "accepted"})
            u = await recv_until(c1_ws, "request.updated")
            assert u and u["request"]["status"] == "accepted"
            await c1_ws.send("ping")
            assert await recv_until(c1_ws, "pong")

    def test_ws_bad_token_rejected(self):
        async def go():
            try:
                async with websockets.connect(f"{WS_URL}?token=bad") as ws:
                    await asyncio.wait_for(ws.recv(), 3)
                return False
            except Exception:
                return True
        assert asyncio.run(go())
