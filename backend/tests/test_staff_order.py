# Staff (restaurant dashboard / staff iPad) ordering: POST /api/staff/requests + regression on /api/device/requests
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
    created = {"requests": [], "rid": None, "devices": [], "tables": [], "cats": []}
    admin = requests.post(f"{API}/auth/quick/admin").json()["token"]
    demo_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": "100001"}).json()["token"]
    demo = requests.get(f"{API}/staff/overview", headers=h(demo_tok)).json()

    # TEST_ second restaurant with own tables / menu / iPads
    r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": "TEST_Second Resto"}).json()
    rid = r["restaurant"]["id"]
    created["rid"] = rid
    requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["7", "8"]})
    setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()
    t7 = next(t for t in setup["tables"] if t["number"] == "7")
    t8 = next(t for t in setup["tables"] if t["number"] == "8")
    created["tables"] = [t7["id"], t8["id"]]
    cat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin), json={"name": "TEST_Mains", "kind": "food"}).json()
    created["cats"].append(cat["id"])
    item = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin), json={"category_id": cat["id"], "name": "TEST_Burger", "price": 12.5}).json()
    off = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin), json={"category_id": cat["id"], "name": "TEST_Off", "price": 3, "available": False}).json()
    cust = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "customer", "table_id": t7["id"]}).json()
    staff = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "staff"}).json()
    created["devices"] = [cust["id"], staff["id"]]
    cust_tok = requests.post(f"{API}/devices/pair", json={"code": cust["pair_code"]}).json()["token"]
    staff_tok = requests.post(f"{API}/devices/pair", json={"code": staff["pair_code"]}).json()["token"]
    second_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": r["restaurant"]["code"]}).json()["token"]

    data = dict(admin=admin, demo_tok=demo_tok, demo=demo, rid=rid, t7=t7, t8=t8, item=item, off=off,
                cust_tok=cust_tok, staff_tok=staff_tok, second_tok=second_tok, created=created)
    yield data

    # cleanup by ids only
    for did in created["devices"]:
        requests.delete(f"{API}/admin/devices/{did}", headers=h(admin))
    for tid in created["tables"]:
        requests.delete(f"{API}/admin/tables/{tid}", headers=h(admin))
    for cid in created["cats"]:
        requests.delete(f"{API}/admin/categories/{cid}", headers=h(admin))
    if created["requests"]:
        db.requests.delete_many({"id": {"$in": created["requests"]}})
    db.restaurants.delete_one({"id": rid, "name": "TEST_Second Resto"})


def _demo_item(demo):
    return next(i for i in demo["menu"]["items"] if i["available"])


class TestStaffOrder:
    def test_restaurant_token_order_demo(self, ctx):
        demo = ctx["demo"]
        table = demo["tables"][0]
        it = _demo_item(demo)
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["demo_tok"]),
                            json={"table_id": table["id"], "type": "order", "items": [{"item_id": it["id"], "quantity": 2}], "note": "TEST_note"})
        assert res.status_code == 200, res.text
        d = res.json()
        ctx["created"]["requests"].append(d["id"])
        assert d["source"] == "staff" and d["status"] == "pending"
        assert d["table_number"] == table["number"]
        assert d["items"][0]["quantity"] == 2 and d["items"][0]["name"] == it["name"]
        assert d["note"] == "TEST_note"
        assert d["device_id"] is None
        lst = requests.get(f"{API}/staff/requests", headers=h(ctx["demo_tok"])).json()
        assert any(x["id"] == d["id"] for x in lst)

    def test_restaurant_token_service_request(self, ctx):
        table = ctx["demo"]["tables"][0]
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["demo_tok"]),
                            json={"table_id": table["id"], "type": "water", "details": "TEST_sparkling"})
        assert res.status_code == 200, res.text
        d = res.json()
        ctx["created"]["requests"].append(d["id"])
        assert d["type"] == "water" and "Water" in d["title"]

    def test_staff_device_token(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["staff_tok"]),
                            json={"table_id": ctx["t8"]["id"], "type": "order", "items": [{"item_id": ctx["item"]["id"], "quantity": 1}]})
        assert res.status_code == 200, res.text
        d = res.json()
        ctx["created"]["requests"].append(d["id"])
        assert d["source"] == "staff" and d["table_number"] == "8"
        assert d["device_id"] == ctx["created"]["devices"][1]

    def test_customer_token_forbidden(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["cust_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "water"})
        assert res.status_code == 403

    def test_no_token(self, ctx):
        res = requests.post(f"{API}/staff/requests", json={"table_id": ctx["t7"]["id"], "type": "water"})
        assert res.status_code in (401, 403)

    def test_other_restaurant_table_rejected(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["demo_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "water"})
        assert res.status_code == 400
        res2 = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                             json={"table_id": ctx["demo"]["tables"][0]["id"], "type": "water"})
        assert res2.status_code == 400

    def test_other_restaurant_item_rejected(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "order", "items": [{"item_id": _demo_item(ctx["demo"])["id"], "quantity": 1}]})
        assert res.status_code == 400

    def test_unavailable_item_rejected(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "order", "items": [{"item_id": ctx["off"]["id"], "quantity": 1}]})
        assert res.status_code == 400

    def test_empty_order_and_missing_table(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "order", "items": []})
        assert res.status_code == 400
        res2 = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]), json={"type": "water"})
        assert res2.status_code == 422
        res3 = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                             json={"table_id": ctx["t7"]["id"], "type": "custom", "details": "  "})
        assert res3.status_code == 400

    def test_staff_order_for_table7_visible_on_customer_ipad(self, ctx):
        res = requests.post(f"{API}/staff/requests", headers=h(ctx["second_tok"]),
                            json={"table_id": ctx["t7"]["id"], "type": "bill"})
        assert res.status_code == 200
        ctx["created"]["requests"].append(res.json()["id"])
        mine = requests.get(f"{API}/device/requests", headers=h(ctx["cust_tok"])).json()
        assert any(x["id"] == res.json()["id"] for x in mine)


class TestDeviceRegression:
    def test_customer_ipad_order(self, ctx):
        res = requests.post(f"{API}/device/requests", headers=h(ctx["cust_tok"]),
                            json={"type": "order", "items": [{"item_id": ctx["item"]["id"], "quantity": 3}], "note": "TEST_"})
        assert res.status_code == 200, res.text
        d = res.json()
        ctx["created"]["requests"].append(d["id"])
        assert d["source"] == "table" and d["table_number"] == "7" and d["items"][0]["quantity"] == 3
        mine = requests.get(f"{API}/device/requests", headers=h(ctx["cust_tok"])).json()
        assert any(x["id"] == d["id"] for x in mine)
        # table 8's staff order must NOT be shown on table 7 iPad
        assert all(x["table_id"] == ctx["t7"]["id"] for x in mine)

    def test_staff_device_cannot_use_device_requests(self, ctx):
        res = requests.post(f"{API}/device/requests", headers=h(ctx["staff_tok"]), json={"type": "water"})
        assert res.status_code == 403

    def test_overview_menu_contains_unavailable_flag(self, ctx):
        ov = requests.get(f"{API}/staff/overview", headers=h(ctx["second_tok"])).json()
        names = {i["name"]: i["available"] for i in ov["menu"]["items"]}
        assert names.get("TEST_Off") is False and names.get("TEST_Burger") is True
