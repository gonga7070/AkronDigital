# Table presence (active/inactive menu screens) via websocket 'table:<id>' + staff overview active_table_ids; Kids category kind
import asyncio
import json
import os
import time
import pytest
import requests
import websockets


def _base():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
    return url.rstrip("/")


BASE = _base()
API = f"{BASE}/api"
WS = BASE.replace("https", "wss").replace("http", "ws") + "/api/ws"


def h(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def ctx():
    a = requests.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"})
    r = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"})
    assert a.status_code == 200 and r.status_code == 200
    c = {"admin": a.json()["token"], "rest": r.json()["token"], "rid": r.json()["restaurant"]["id"], "cats": []}
    ov = requests.get(f"{API}/staff/overview", headers=h(c["rest"])).json()
    c["tables"] = ov["tables"]
    yield c
    for cid in c["cats"]:
        requests.delete(f"{API}/admin/categories/{cid}", headers=h(c["admin"]))


def active(c):
    return set(requests.get(f"{API}/staff/overview", headers=h(c["rest"])).json()["active_table_ids"])


def test_overview_has_active_ids(ctx):
    ov = requests.get(f"{API}/staff/overview", headers=h(ctx["rest"])).json()
    assert isinstance(ov["active_table_ids"], list)
    tids = {t["id"] for t in ctx["tables"]}
    assert set(ov["active_table_ids"]) <= tids


def test_presence_set_move_close(ctx):
    free = [t for t in ctx["tables"] if t["id"] not in active(ctx)]
    assert len(free) >= 2
    t1, t2 = free[0]["id"], free[1]["id"]

    async def run():
        async with websockets.connect(f"{WS}?token={ctx['rest']}") as ws:
            await ws.send(f"table:{t1}")
            await asyncio.sleep(1)
            a1 = active(ctx)
            assert t1 in a1
            # presence broadcast received
            got = []
            try:
                while True:
                    m = json.loads(await asyncio.wait_for(ws.recv(), 1))
                    got.append(m)
            except asyncio.TimeoutError:
                pass
            assert any(m.get("type") == "tables.presence" and t1 in m["active_table_ids"] for m in got)
            await ws.send(f"table:{t2}")
            await asyncio.sleep(1)
            a2 = active(ctx)
            assert t2 in a2 and t1 not in a2
            # unknown/foreign table id -> ignored (keeps current table)
            await ws.send("table:bogus-id")
            await asyncio.sleep(1)
            a3 = active(ctx)
            assert t2 in a3 and "bogus-id" not in a3
            await ws.send(f"table:{t1}")
            await asyncio.sleep(1)
        time.sleep(1.5)
        assert t1 not in active(ctx)
    asyncio.run(run())


def test_two_screens_same_table(ctx):
    free = [t for t in ctx["tables"] if t["id"] not in active(ctx)]
    t1 = free[0]["id"]

    async def run():
        async with websockets.connect(f"{WS}?token={ctx['rest']}") as a:
            async with websockets.connect(f"{WS}?token={ctx['rest']}") as b:
                await a.send(f"table:{t1}")
                await b.send(f"table:{t1}")
                await asyncio.sleep(1)
                assert t1 in active(ctx)
            await asyncio.sleep(1.5)
            assert t1 in active(ctx)  # still one screen open
        await asyncio.sleep(1.5)
        assert t1 not in active(ctx)
    asyncio.run(run())


def test_kids_category_create_delete(ctx):
    r = requests.post(f"{API}/admin/restaurants/{ctx['rid']}/categories",
                      json={"name": "TEST_KidsZone", "kind": "kids"}, headers=h(ctx["admin"]))
    assert r.status_code == 200, r.text
    d = r.json()
    ctx["cats"].append(d["id"])
    assert d["kind"] == "kids"
    ov = requests.get(f"{API}/staff/overview", headers=h(ctx["rest"])).json()
    assert any(c["id"] == d["id"] and c["kind"] == "kids" for c in ov["menu"]["categories"])
    dl = requests.delete(f"{API}/admin/categories/{d['id']}", headers=h(ctx["admin"]))
    assert dl.status_code == 200
    ctx["cats"].remove(d["id"])
    ov = requests.get(f"{API}/staff/overview", headers=h(ctx["rest"])).json()
    assert not any(c["id"] == d["id"] for c in ov["menu"]["categories"])
