# Owner console: mark restaurant inactive/active and enforcement on login, staff APIs, websocket, quick-entry
import os
import asyncio
import pytest
import requests
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
WS_URL = BASE_URL.replace("https://", "wss://").replace("http://", "ws://") + "/api/ws"
OWNER = {"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}


@pytest.fixture(scope="module")
def owner():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/admin/login", json=OWNER)
    if r.status_code != 200:
        pytest.skip("owner login failed")
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="module")
def resto(owner):
    r = owner.post(f"{BASE_URL}/api/admin/restaurants", json={
        "name": "TEST_Status Resto", "table_count": 3,
        "categories": [{"name": "Mains", "kind": "food"}]})
    assert r.status_code == 200, r.text
    d = r.json()
    yield d
    owner.post(f"{BASE_URL}/api/admin/restaurants/{d['restaurant']['id']}/delete",
               json={"restaurant_code": d["credentials"]["restaurant_code"]})


def login(creds):
    return requests.post(f"{BASE_URL}/api/auth/restaurant/login", json=creds)


def set_status(owner, rid, st):
    r = owner.put(f"{BASE_URL}/api/admin/restaurants/{rid}", json={"status": st})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == st
    return r.json()


async def ws_kicked_on_inactive(token, owner, rid):
    async with websockets.connect(f"{WS_URL}?token={token}") as ws:
        await ws.send("ping")
        msg = await asyncio.wait_for(ws.recv(), 10)
        assert "pong" in msg
        await asyncio.to_thread(set_status, owner, rid, "inactive")
        try:
            while True:
                await asyncio.wait_for(ws.recv(), 10)
        except websockets.ConnectionClosed as e:
            return e.code


async def ws_connect_code(token):
    try:
        async with websockets.connect(f"{WS_URL}?token={token}") as ws:
            await ws.send("ping")
            await asyncio.wait_for(ws.recv(), 10)
            return "open"
    except websockets.ConnectionClosed as e:
        return e.code
    except websockets.InvalidStatus as e:
        return f"http{e.response.status_code}"


class TestStatusToggle:
    def test_full_cycle(self, owner, resto):
        rid = resto["restaurant"]["id"]
        creds = resto["credentials"]
        # active: login + staff ok
        lr = login(creds)
        assert lr.status_code == 200
        tok = lr.json()["token"]
        h = {"Authorization": f"Bearer {tok}"}
        ov = requests.get(f"{BASE_URL}/api/staff/overview", headers=h)
        assert ov.status_code == 200
        n_tables = len(ov.json().get("tables", []))

        # ws open then kicked with 4401 when marked inactive
        code = asyncio.run(ws_kicked_on_inactive(tok, owner, rid))
        assert code == 4401, code

        # inactive: GET reflects, list shows it
        assert owner.get(f"{BASE_URL}/api/admin/restaurants/{rid}").json()["status"] == "inactive"
        lst = owner.get(f"{BASE_URL}/api/admin/restaurants").json()
        assert [x for x in lst if x["id"] == rid][0]["status"] == "inactive"

        # login refused 403
        r = login(creds)
        assert r.status_code == 403, r.text
        assert "inactive" in r.json()["detail"]
        # wrong password still 401 (no status leak)
        assert login({**creds, "password": "wrong"}).status_code == 401
        # existing token refused on staff endpoints
        for path in ["/api/staff/overview", "/api/staff/requests", "/api/staff/history", "/api/auth/me"]:
            rr = requests.get(f"{BASE_URL}{path}", headers=h)
            assert rr.status_code == 403, (path, rr.status_code)
        rr = requests.post(f"{BASE_URL}/api/staff/requests", headers=h, json={"type": "water"})
        assert rr.status_code == 403
        # ws reconnect refused
        # server closes before accept -> handshake rejected (HTTP 403) on the public ingress
        assert asyncio.run(ws_connect_code(tok)) in (4401, "http403")
        # quick entry
        qa = requests.get(f"{BASE_URL}/api/auth/quick-access").json()
        q = requests.post(f"{BASE_URL}/api/auth/quick/restaurant", json={"restaurant_code": creds["restaurant_code"]})
        assert q.status_code == 403

        # reactivate
        set_status(owner, rid, "active")
        r = login(creds)
        assert r.status_code == 200
        # old token works again too (pv unchanged)
        ov2 = requests.get(f"{BASE_URL}/api/staff/overview", headers=h)
        assert ov2.status_code == 200
        assert len(ov2.json().get("tables", [])) == n_tables == 3
        assert asyncio.run(ws_connect_code(r.json()["token"])) == "open"
        print("quick-access enabled:", qa)

    def test_invalid_status_rejected(self, owner, resto):
        rid = resto["restaurant"]["id"]
        r = owner.put(f"{BASE_URL}/api/admin/restaurants/{rid}", json={"status": "bogus"})
        assert r.status_code == 422

    def test_staff_cannot_toggle(self, resto):
        tok = login(resto["credentials"]).json()["token"]
        r = requests.put(f"{BASE_URL}/api/admin/restaurants/{resto['restaurant']['id']}",
                         headers={"Authorization": f"Bearer {tok}"}, json={"status": "active"})
        assert r.status_code == 403

    def test_demo_untouched(self, owner):
        lst = owner.get(f"{BASE_URL}/api/admin/restaurants").json()
        demo = [x for x in lst if x["code"] == "100001"][0]
        assert demo["status"] == "active"
