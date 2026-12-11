# Waiter ↔ table assignment: /api/staff/waiters CRUD, auth isolation, waiter_name on new requests, WS broadcast
import os
import json
import asyncio
import pytest
import requests
from pymongo import MongoClient


def _frontend_url():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
    return url.rstrip("/")


BASE_URL = _frontend_url()
API = f"{BASE_URL}/api"


def _mongo():
    env = {}
    with open("/app/backend/.env") as f:
        for line in f:
            if "=" in line:
                k, v = line.strip().split("=", 1)
                env[k] = v.strip('"')
    return MongoClient(env["MONGO_URL"])[env["DB_NAME"]]


def h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def ctx():
    db = _mongo()
    created = {"requests": [], "waiters": [], "rid": None}
    admin = requests.post(f"{API}/auth/quick/admin").json()["token"]
    demo_tok = requests.post(f"{API}/auth/restaurant/login",
                             json={"restaurant_code": "100001", "password": "demo-bistro-2026"}).json()["token"]
    demo = requests.get(f"{API}/staff/overview", headers=h(demo_tok)).json()
    tables = {t["number"]: t for t in demo["tables"]}

    r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": "TEST_Waiter Resto"}).json()
    rid = r["restaurant"]["id"]
    created["rid"] = rid
    requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["7", "8"]})
    setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()
    t7 = next(t for t in setup["tables"] if t["number"] == "7")
    t8 = next(t for t in setup["tables"] if t["number"] == "8")
    cust = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "customer", "table_id": t7["id"]}).json()
    staff = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "staff"}).json()
    cust_tok = requests.post(f"{API}/devices/pair", json={"code": cust["pair_code"]}).json()["token"]
    staff_tok = requests.post(f"{API}/devices/pair", json={"code": staff["pair_code"]}).json()["token"]
    second_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": r["restaurant"]["code"]}).json()["token"]
    yield dict(db=db, admin=admin, demo_tok=demo_tok, demo=demo, tables=tables, rid=rid, code=r["restaurant"]["code"],
               t7=t7, t8=t8, cust_tok=cust_tok, staff_tok=staff_tok, second_tok=second_tok, created=created)
    for wid in created["waiters"]:
        requests.delete(f"{API}/staff/waiters/{wid}", headers=h(demo_tok))
    if created["requests"]:
        db.requests.delete_many({"id": {"$in": created["requests"]}})
    requests.post(f"{API}/admin/restaurants/{rid}/delete", headers=h(admin), json={"restaurant_code": r["restaurant"]["code"]})


def _waiter(ctx, wid, tok=None):
    ov = requests.get(f"{API}/staff/overview", headers=h(tok or ctx["demo_tok"])).json()
    return next((w for w in ov["waiters"] if w["id"] == wid), None)


class TestWaiterCRUD:
    def test_create_and_overview(self, ctx):
        t4, t5 = ctx["tables"]["4"]["id"], ctx["tables"]["5"]["id"]
        res = requests.post(f"{API}/staff/waiters", headers=h(ctx["demo_tok"]),
                            json={"name": "  TEST_Ana  ", "table_ids": [t4, t5, t4, "bogus", ctx["t7"]["id"]]})
        assert res.status_code == 200, res.text
        w = res.json()
        ctx["created"]["waiters"].append(w["id"])
        ctx["ana"] = w["id"]
        assert "_id" not in w
        assert w["name"] == "TEST_Ana"
        assert w["table_ids"] == [t4, t5]  # dedupe + invalid/foreign ignored
        got = _waiter(ctx, w["id"])
        assert got and got["table_ids"] == [t4, t5]

    def test_move_table_to_other_waiter(self, ctx):
        t5, t6 = ctx["tables"]["5"]["id"], ctx["tables"]["6"]["id"]
        res = requests.post(f"{API}/staff/waiters", headers=h(ctx["demo_tok"]), json={"name": "TEST_Ben", "table_ids": [t5, t6]})
        assert res.status_code == 200, res.text
        ctx["created"]["waiters"].append(res.json()["id"])
        ctx["ben"] = res.json()["id"]
        assert _waiter(ctx, ctx["ana"])["table_ids"] == [ctx["tables"]["4"]["id"]]
        assert _waiter(ctx, ctx["ben"])["table_ids"] == [t5, t6]

    def test_update_rename(self, ctx):
        t4 = ctx["tables"]["4"]["id"]
        res = requests.put(f"{API}/staff/waiters/{ctx['ana']}", headers=h(ctx["demo_tok"]), json={"name": "TEST_Ana2", "table_ids": [t4]})
        assert res.status_code == 200 and res.json()["name"] == "TEST_Ana2"
        assert _waiter(ctx, ctx["ana"])["name"] == "TEST_Ana2"

    def test_validation(self, ctx):
        assert requests.post(f"{API}/staff/waiters", headers=h(ctx["demo_tok"]), json={"name": "", "table_ids": []}).status_code == 422
        assert requests.post(f"{API}/staff/waiters", headers=h(ctx["demo_tok"]), json={"name": "x" * 61}).status_code == 422
        assert requests.put(f"{API}/staff/waiters/nope", headers=h(ctx["demo_tok"]), json={"name": "TEST_x"}).status_code == 404
        assert requests.delete(f"{API}/staff/waiters/nope", headers=h(ctx["demo_tok"])).status_code == 404

    def test_whitespace_only_name(self, ctx):
        res = requests.post(f"{API}/staff/waiters", headers=h(ctx["demo_tok"]), json={"name": "   ", "table_ids": []})
        if res.status_code == 200:
            ctx["created"]["waiters"].append(res.json()["id"])
        assert res.status_code in (400, 422), f"whitespace-only name accepted -> name={res.json().get('name')!r}"


class TestWaiterAuth:
    def test_other_restaurant_cannot_edit(self, ctx):
        put = requests.put(f"{API}/staff/waiters/{ctx['ana']}", headers=h(ctx["second_tok"]), json={"name": "TEST_hack", "table_ids": []})
        assert put.status_code == 404
        assert requests.delete(f"{API}/staff/waiters/{ctx['ana']}", headers=h(ctx["second_tok"])).status_code == 404
        ov = requests.get(f"{API}/staff/overview", headers=h(ctx["second_tok"])).json()
        assert all(w["id"] != ctx["ana"] for w in ov["waiters"])
        assert _waiter(ctx, ctx["ana"])["name"] == "TEST_Ana2"

    def test_admin_and_customer_rejected(self, ctx):
        for tok in (ctx["admin"], ctx["cust_tok"]):
            assert requests.post(f"{API}/staff/waiters", headers=h(tok), json={"name": "TEST_no"}).status_code == 403
            assert requests.put(f"{API}/staff/waiters/{ctx['ana']}", headers=h(tok), json={"name": "TEST_no"}).status_code == 403
            assert requests.delete(f"{API}/staff/waiters/{ctx['ana']}", headers=h(tok)).status_code == 403
        assert requests.post(f"{API}/staff/waiters", json={"name": "TEST_no"}).status_code == 401

    def test_staff_ipad_can_manage(self, ctx):
        res = requests.post(f"{API}/staff/waiters", headers=h(ctx["staff_tok"]), json={"name": "TEST_Cora", "table_ids": [ctx["t7"]["id"]]})
        assert res.status_code == 200, res.text
        ctx["cora"] = res.json()["id"]
        assert res.json()["restaurant_id"] == ctx["rid"]


class TestWaiterOnRequests:
    def test_staff_request_with_waiter(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["demo_tok"]),
                            json={"table_id": ctx["tables"]["4"]["id"], "type": "water", "details": "TEST_w"})
        assert res.status_code == 200, res.text
        ctx["created"]["requests"].append(res.json()["id"])
        assert res.json()["waiter_name"] == "TEST_Ana2"

    def test_staff_request_without_waiter(self, ctx):
        # Table 14 – no waiter expected
        ov = requests.get(f"{API}/staff/overview", headers=h(ctx["demo_tok"])).json()
        t14 = ctx["tables"]["14"]["id"]
        assert not any(t14 in w["table_ids"] for w in ov["waiters"])
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["demo_tok"]),
                            json={"table_id": t14, "type": "napkins", "details": "TEST_n"})
        assert res.status_code == 200
        ctx["created"]["requests"].append(res.json()["id"])
        assert res.json()["waiter_name"] == ""

    def test_customer_ipad_request_with_waiter(self, ctx):
        res = requests.post(f"{API}/device/requests", headers=h(ctx["cust_tok"]), json={"type": "waiter", "details": "TEST_c"})
        assert res.status_code == 200, res.text
        assert res.json()["waiter_name"] == "TEST_Cora"
        lst = requests.get(f"{API}/staff/requests", headers=h(ctx["second_tok"])).json()
        assert any(x["id"] == res.json()["id"] and x["waiter_name"] == "TEST_Cora" for x in lst)

    def test_existing_requests_keep_snapshot(self, ctx):
        # renaming waiter after the order should not rewrite stored waiter_name
        rid0 = ctx["created"]["requests"][0]
        requests.put(f"{API}/staff/waiters/{ctx['ana']}", headers=h(ctx["demo_tok"]), json={"name": "TEST_Ana3", "table_ids": [ctx["tables"]["4"]["id"]]})
        lst = requests.get(f"{API}/staff/requests", headers=h(ctx["demo_tok"])).json()
        r = next(x for x in lst if x["id"] == rid0)
        assert r["waiter_name"] == "TEST_Ana2"


class TestWaiterWS:
    def test_ws_broadcast(self, ctx):
        import websockets

        async def run():
            url = API.replace("https://", "wss://").replace("http://", "ws://") + f"/ws?token={ctx['demo_tok']}"
            async with websockets.connect(url) as ws:
                await asyncio.sleep(0.5)
                await asyncio.to_thread(requests.put, f"{API}/staff/waiters/{ctx['ben']}", headers=h(ctx["demo_tok"]),
                                        json={"name": "TEST_Ben2", "table_ids": [ctx["tables"]["6"]["id"]]})
                for _ in range(10):
                    msg = json.loads(await asyncio.wait_for(ws.recv(), 5))
                    if msg.get("type") == "waiters.updated":
                        return True
            return False
        assert asyncio.run(run())

    def test_delete(self, ctx):
        res = requests.delete(f"{API}/staff/waiters/{ctx['ben']}", headers=h(ctx["demo_tok"]))
        assert res.status_code == 200
        ctx["created"]["waiters"].remove(ctx["ben"])
        assert _waiter(ctx, ctx["ben"]) is None
