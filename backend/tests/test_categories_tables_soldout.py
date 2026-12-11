# Iteration 6: create restaurant with preset/custom categories + table_count, staff sold-out toggle, order rejection
import os
import pytest
import requests

BASE_URL = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0].rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}


def _admin_h():
    t = requests.post(f"{API}/auth/admin/login", json=ADMIN).json()["token"]
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def ctx():
    h = _admin_h()
    cats = [{"name": n, "kind": k} for n, k in [("Starters", "food"), ("Mains", "food"), ("Desserts", "food"),
                                                ("Soft drinks", "drink"), ("Hot drinks", "drink"), ("Brunch", "food")]]
    r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_T1Iter6", "currency": "EUR", "table_count": 6,
                                                         "categories": cats}, headers=h)
    assert r.status_code == 200, r.text
    d = r.json()
    rid, code, pw = d["restaurant"]["id"], d["credentials"]["restaurant_code"], d["credentials"]["password"]
    menu = requests.get(f"{API}/admin/restaurants/{rid}/menu", headers=h).json()
    cat_ids = {c["name"]: c["id"] for c in menu["categories"]}
    item = requests.post(f"{API}/admin/restaurants/{rid}/items", json={"category_id": cat_ids["Brunch"], "name": "TEST_Pancakes", "price": 9}, headers=h).json()
    setup = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h).json()
    tables = {t["number"]: t["id"] for t in setup["tables"]}
    cust = requests.post(f"{API}/admin/restaurants/{rid}/devices", json={"kind": "customer", "table_id": tables["1"], "label": "TEST_C"}, headers=h).json()
    staff = requests.post(f"{API}/admin/restaurants/{rid}/devices", json={"kind": "staff", "label": "TEST_S"}, headers=h).json()
    ctok = requests.post(f"{API}/devices/pair", json={"code": cust["pair_code"]}).json()["token"]
    stok = requests.post(f"{API}/devices/pair", json={"code": staff["pair_code"]}).json()["token"]
    rtok = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": code, "password": pw}).json()["token"]
    c = dict(h=h, rid=rid, code=code, menu=menu, tables=tables, item=item["id"],
             ch={"Authorization": f"Bearer {ctok}"}, sh={"Authorization": f"Bearer {stok}"}, rh={"Authorization": f"Bearer {rtok}"})
    yield c
    print(requests.post(f"{API}/admin/restaurants/{rid}/delete", json={"restaurant_code": code}, headers=h).json())


class TestCreate:
    def test_categories_created_in_order(self, ctx):
        names = [(c["name"], c["kind"]) for c in ctx["menu"]["categories"]]
        assert names == [("Starters", "food"), ("Mains", "food"), ("Desserts", "food"), ("Soft drinks", "drink"),
                         ("Hot drinks", "drink"), ("Brunch", "food")]

    def test_tables_1_to_6(self, ctx):
        assert sorted(ctx["tables"], key=int) == ["1", "2", "3", "4", "5", "6"]

    def test_zero_tables_no_categories(self, ctx):
        r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_T1Iter6_zero", "currency": "EUR", "table_count": 0, "categories": []}, headers=ctx["h"])
        assert r.status_code == 200
        d = r.json()
        rid = d["restaurant"]["id"]
        try:
            assert requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=ctx["h"]).json()["tables"] == []
            assert requests.get(f"{API}/admin/restaurants/{rid}/menu", headers=ctx["h"]).json()["categories"] == []
        finally:
            requests.post(f"{API}/admin/restaurants/{rid}/delete", json={"restaurant_code": d["credentials"]["restaurant_code"]}, headers=ctx["h"])

    def test_legacy_payload_without_fields(self, ctx):
        r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_T1Iter6_legacy", "currency": "EUR"}, headers=ctx["h"])
        assert r.status_code == 200
        d = r.json()
        requests.post(f"{API}/admin/restaurants/{d['restaurant']['id']}/delete", json={"restaurant_code": d["credentials"]["restaurant_code"]}, headers=ctx["h"])

    def test_invalid_table_count(self, ctx):
        r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_bad", "currency": "EUR", "table_count": 301}, headers=ctx["h"])
        assert r.status_code == 422
        r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_bad", "currency": "EUR", "table_count": -1}, headers=ctx["h"])
        assert r.status_code == 422

    def test_duplicate_category_names_deduped(self, ctx):
        r = requests.post(f"{API}/admin/restaurants", json={"name": "TEST_T1Iter6_dup", "currency": "EUR",
                                                             "categories": [{"name": "Wine", "kind": "drink"}, {"name": " wine ", "kind": "drink"}]}, headers=ctx["h"])
        assert r.status_code == 200
        d = r.json()
        try:
            cats = requests.get(f"{API}/admin/restaurants/{d['restaurant']['id']}/menu", headers=ctx["h"]).json()["categories"]
            assert [c["name"] for c in cats] == ["Wine"]
        finally:
            requests.post(f"{API}/admin/restaurants/{d['restaurant']['id']}/delete", json={"restaurant_code": d["credentials"]["restaurant_code"]}, headers=ctx["h"])


class TestSoldOut:
    def _order(self, ctx, headers=None):
        return requests.post(f"{API}/device/requests", json={"type": "order", "items": [{"item_id": ctx["item"], "quantity": 1}]}, headers=headers or ctx["ch"])

    def test_restaurant_token_sets_sold_out(self, ctx):
        r = requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": True}, headers=ctx["rh"])
        assert r.status_code == 200 and r.json()["sold_out"] is True
        me = requests.get(f"{API}/device/me", headers=ctx["ch"]).json()
        it = next(i for i in me["menu"]["items"] if i["id"] == ctx["item"])
        assert it["sold_out"] is True  # still shown to customer

    def test_order_rejected_when_sold_out(self, ctx):
        r = self._order(ctx)
        assert r.status_code == 400
        assert r.json()["detail"] == "Sorry, TEST_Pancakes is sold out."
        r2 = requests.post(f"{API}/staff/requests", json={"type": "order", "table_id": ctx["tables"]["2"], "items": [{"item_id": ctx["item"], "quantity": 1}]}, headers=ctx["rh"])
        assert r2.status_code == 400

    def test_staff_device_toggles_back(self, ctx):
        r = requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": False}, headers=ctx["sh"])
        assert r.status_code == 200 and r.json()["sold_out"] is False
        o = self._order(ctx)
        assert o.status_code == 200 and o.json()["items"][0]["name"] == "TEST_Pancakes"

    def test_customer_token_forbidden(self, ctx):
        r = requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": True}, headers=ctx["ch"])
        assert r.status_code == 403

    def test_other_restaurant_item_404(self, ctx):
        demo = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"}).json()["token"]
        r = requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": True}, headers={"Authorization": f"Bearer {demo}"})
        assert r.status_code == 404
        r = requests.patch(f"{API}/staff/items/nonexistent", json={"sold_out": True}, headers=ctx["rh"])
        assert r.status_code == 404

    def test_invalid_body_and_unauth(self, ctx):
        assert requests.patch(f"{API}/staff/items/{ctx['item']}", json={}, headers=ctx["rh"]).status_code == 422
        assert requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": True}).status_code in (401, 403)

    def test_websocket_menu_updated_reaches_customer(self, ctx):
        import asyncio, json as _j, websockets
        ws_url = BASE_URL.replace("https", "wss") + "/api/ws"
        tok = ctx["ch"]["Authorization"].split()[1]

        async def run():
            async with websockets.connect(f"{ws_url}?token={tok}") as ws:
                await asyncio.sleep(0.5)
                await asyncio.to_thread(requests.patch, f"{API}/staff/items/{ctx['item']}", json={"sold_out": True}, headers=ctx["rh"])
                for _ in range(5):
                    m = _j.loads(await asyncio.wait_for(ws.recv(), 5))
                    if m.get("type") == "menu.updated":
                        return m
        m = asyncio.run(run())
        requests.patch(f"{API}/staff/items/{ctx['item']}", json={"sold_out": False}, headers=ctx["rh"])
        assert m and m["item"]["id"] == ctx["item"] and m["item"]["sold_out"] is True
