# Order history (GET /api/staff/history) + 45-day retention (TTL expires_at) + realtime regression
import os
import json
import asyncio
from datetime import datetime, timedelta, timezone

import pytest
import requests
import websockets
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
    created = {"requests": [], "rid": None, "tables": []}
    demo_login = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"})
    assert demo_login.status_code == 200, demo_login.text
    demo_tok = demo_login.json()["token"]
    adm = requests.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"})
    assert adm.status_code == 200, adm.text
    admin = adm.json()["token"]
    demo = requests.get(f"{API}/staff/overview", headers=h(demo_tok)).json()
    r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": "TEST_History Resto"}).json()
    rid = r["restaurant"]["id"]
    created["rid"] = rid
    requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["77"]})
    setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()
    t77 = setup["tables"][0]
    created["tables"].append(t77["id"])
    second_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": r["restaurant"]["code"]}).json()["token"]
    yield dict(db=db, demo_tok=demo_tok, admin=admin, demo=demo, rid=rid, t77=t77, second_tok=second_tok, created=created)
    if created["requests"]:
        db.requests.delete_many({"id": {"$in": created["requests"]}})
    for tid in created["tables"]:
        requests.delete(f"{API}/admin/tables/{tid}", headers=h(admin))
    db.restaurants.delete_one({"id": rid, "name": "TEST_History Resto"})


class TestHistory:
    def test_no_token_401(self):
        assert requests.get(f"{API}/staff/history").status_code == 401

    def test_admin_token_forbidden(self, ctx):
        assert requests.get(f"{API}/staff/history", headers=h(ctx["admin"])).status_code == 403

    def test_demo_history_shape(self, ctx):
        res = requests.get(f"{API}/staff/history", params={"days": 30}, headers=h(ctx["demo_tok"]))
        assert res.status_code == 200
        rows = res.json()
        assert len(rows) >= 60
        rid = ctx["demo"]["restaurant"]["id"] if "restaurant" in ctx["demo"] else None
        since = (datetime.now(timezone.utc) - timedelta(days=30, minutes=1)).isoformat()
        created = [r["created_at"] for r in rows]
        assert created == sorted(created, reverse=True)
        for r in rows:
            assert "_id" not in r and "expires_at" not in r
            assert r["created_at"] >= since
            if rid:
                assert r["restaurant_id"] == rid
        assert len({r["restaurant_id"] for r in rows}) == 1
        assert sum(1 for r in rows if r.get("demo_history")) >= 60
        statuses = {r["status"] for r in rows}
        assert "completed" in statuses

    def test_days_cap_45(self, ctx):
        r45 = requests.get(f"{API}/staff/history", params={"days": 45}, headers=h(ctx["demo_tok"])).json()
        r999 = requests.get(f"{API}/staff/history", params={"days": 999}, headers=h(ctx["demo_tok"])).json()
        assert len(r999) == len(r45)
        since = (datetime.now(timezone.utc) - timedelta(days=45, minutes=1)).isoformat()
        assert all(r["created_at"] >= since for r in r999)
        r1 = requests.get(f"{API}/staff/history", params={"days": 0}, headers=h(ctx["demo_tok"]))
        assert r1.status_code == 200

    def test_isolation_and_new_request_expires(self, ctx):
        # new request on TEST restaurant — check expires_at and realtime ws broadcast
        async def run():
            url = BASE_URL.replace("https://", "wss://").replace("http://", "ws://") + f"/api/ws?token={ctx['second_tok']}"
            async with websockets.connect(url) as ws:
                res = await asyncio.to_thread(requests.post, f"{API}/staff/requests",
                                              json={"type": "custom", "details": "TEST_history ping", "table_id": ctx["t77"]["id"]},
                                              headers=h(ctx["second_tok"]))
                assert res.status_code == 200, res.text
                body = res.json()
                ctx["created"]["requests"].append(body["id"])
                assert "expires_at" not in body
                got = None
                for _ in range(10):
                    msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=10))
                    if msg.get("type") == "request.created":
                        got = msg
                        break
                assert got and got["request"]["id"] == body["id"]
                assert "expires_at" not in got["request"]
                return body
        body = asyncio.run(run())
        doc = ctx["db"].requests.find_one({"id": body["id"]})
        created = datetime.fromisoformat(doc["created_at"]).replace(tzinfo=None)
        delta = doc["expires_at"] - created
        assert abs(delta.total_seconds() - 45 * 86400) < 5
        # isolation
        second = requests.get(f"{API}/staff/history", headers=h(ctx["second_tok"])).json()
        assert [r["id"] for r in second] == [body["id"]]
        demo = requests.get(f"{API}/staff/history", params={"days": 45}, headers=h(ctx["demo_tok"])).json()
        assert body["id"] not in {r["id"] for r in demo}

    def test_ttl_index(self, ctx):
        idx = {i["name"]: i for i in ctx["db"].requests.list_indexes()}
        assert idx["expires_at_1"]["expireAfterSeconds"] == 0
        assert ctx["db"].requests.count_documents({"expires_at": {"$exists": False}}) == 0
