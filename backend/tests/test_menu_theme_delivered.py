# Menu theme (light/dark per restaurant) + Waiting -> Delivered request flow, on an isolated TEST_ restaurant
import os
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


API = f"{_frontend_url()}/api"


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
    admin = requests.post(f"{API}/auth/quick/admin").json()["token"]
    r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": "TEST_Theme Resto"}).json()
    rid = r["restaurant"]["id"]
    created = {"devices": [], "tables": [], "cats": [], "requests": []}
    requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["5"]})
    t5 = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()["tables"][0]
    created["tables"].append(t5["id"])
    cat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin), json={"name": "TEST_Mains", "kind": "food"}).json()
    created["cats"].append(cat["id"])
    item = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin), json={"category_id": cat["id"], "name": "TEST_Steak", "price": 20}).json()
    cust = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "customer", "table_id": t5["id"]}).json()
    staff = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "staff"}).json()
    created["devices"] += [cust["id"], staff["id"]]
    cust_tok = requests.post(f"{API}/devices/pair", json={"code": cust["pair_code"]}).json()["token"]
    staff_tok = requests.post(f"{API}/devices/pair", json={"code": staff["pair_code"]}).json()["token"]
    rest_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": r["restaurant"]["code"]}).json()["token"]
    yield dict(admin=admin, rid=rid, r=r["restaurant"], t5=t5, item=item, cust_tok=cust_tok, staff_tok=staff_tok,
               rest_tok=rest_tok, created=created)
    for did in created["devices"]:
        requests.delete(f"{API}/admin/devices/{did}", headers=h(admin))
    for tid in created["tables"]:
        requests.delete(f"{API}/admin/tables/{tid}", headers=h(admin))
    for cid in created["cats"]:
        requests.delete(f"{API}/admin/categories/{cid}", headers=h(admin))
    if created["requests"]:
        db.requests.delete_many({"id": {"$in": created["requests"]}})
    db.restaurants.delete_one({"id": rid, "name": "TEST_Theme Resto"})


# --- menu_theme ---
class TestMenuTheme:
    def test_default_light(self, ctx):
        got = requests.get(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["admin"]))
        assert got.status_code == 200
        data = got.json()
        r = data.get("restaurant", data)
        assert r.get("menu_theme", "light") == "light"

    def test_set_dark_and_propagates(self, ctx):
        res = requests.put(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["admin"]), json={"menu_theme": "dark"})
        assert res.status_code == 200, res.text
        assert res.json()["menu_theme"] == "dark"
        me = requests.get(f"{API}/device/me", headers=h(ctx["cust_tok"])).json()
        assert me["restaurant"]["menu_theme"] == "dark"
        me_s = requests.get(f"{API}/device/me", headers=h(ctx["staff_tok"])).json()
        assert me_s["restaurant"]["menu_theme"] == "dark"
        ov = requests.get(f"{API}/staff/overview", headers=h(ctx["rest_tok"])).json()
        assert ov["restaurant"]["menu_theme"] == "dark"
        assert "password_hash" not in ov["restaurant"]

    def test_invalid_theme_422(self, ctx):
        for bad in ["blue", "DARK", "", 1]:
            res = requests.put(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["admin"]), json={"menu_theme": bad})
            assert res.status_code == 422, (bad, res.status_code)

    def test_other_update_keeps_theme(self, ctx):
        res = requests.put(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["admin"]), json={"tagline": "TEST_tag"})
        assert res.status_code == 200
        assert res.json()["menu_theme"] == "dark"

    def test_set_light_back(self, ctx):
        res = requests.put(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["admin"]), json={"menu_theme": "light"})
        assert res.json()["menu_theme"] == "light"
        ov = requests.get(f"{API}/staff/overview", headers=h(ctx["rest_tok"])).json()
        assert ov["restaurant"]["menu_theme"] == "light"

    def test_non_admin_cannot_set(self, ctx):
        res = requests.put(f"{API}/admin/restaurants/{ctx['rid']}", headers=h(ctx["rest_tok"]), json={"menu_theme": "dark"})
        assert res.status_code in (401, 403)


# --- Waiting -> Delivered flow ---
class TestDeliveredFlow:
    def test_order_waiting_then_delivered(self, ctx):
        res = requests.post(f"{API}/device/requests", headers=h(ctx["cust_tok"]),
                            json={"type": "order", "items": [{"item_id": ctx["item"]["id"], "quantity": 2}], "note": "TEST_note"})
        assert res.status_code == 200, res.text
        req = res.json()
        ctx["created"]["requests"].append(req["id"])
        assert req["status"] == "pending" and req["table_number"] == "5"
        open_ = requests.get(f"{API}/staff/requests", headers=h(ctx["staff_tok"]), params={"scope": "open"}).json()
        assert any(x["id"] == req["id"] for x in open_)
        p = requests.patch(f"{API}/staff/requests/{req['id']}", headers=h(ctx["staff_tok"]), json={"status": "completed"})
        assert p.status_code == 200 and p.json()["status"] == "completed"
        open_ = requests.get(f"{API}/staff/requests", headers=h(ctx["staff_tok"]), params={"scope": "open"}).json()
        assert not any(x["id"] == req["id"] for x in open_)
        done = requests.get(f"{API}/staff/requests", headers=h(ctx["staff_tok"]), params={"scope": "completed"}).json()
        assert any(x["id"] == req["id"] for x in done)
        mine = requests.get(f"{API}/device/requests", headers=h(ctx["cust_tok"])).json()
        assert next(x for x in mine if x["id"] == req["id"])["status"] == "completed"
        again = requests.patch(f"{API}/staff/requests/{req['id']}", headers=h(ctx["staff_tok"]), json={"status": "completed"})
        assert again.status_code == 400

    def test_cancel_moves_to_cancelled(self, ctx):
        req = requests.post(f"{API}/device/requests", headers=h(ctx["cust_tok"]), json={"type": "water", "note": "TEST_"}).json()
        ctx["created"]["requests"].append(req["id"])
        p = requests.patch(f"{API}/staff/requests/{req['id']}", headers=h(ctx["staff_tok"]), json={"status": "cancelled"})
        assert p.status_code == 200
        c = requests.get(f"{API}/staff/requests", headers=h(ctx["staff_tok"]), params={"scope": "cancelled"}).json()
        assert any(x["id"] == req["id"] for x in c)
