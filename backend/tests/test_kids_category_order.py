# Kids category kind + order category mapping (food if any food/kids line) + TEST_ restaurant with kids categories
import os
import pytest
import requests


def _base():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
    return url.rstrip("/")


API = f"{_base()}/api"


def h(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def ctx():
    a = requests.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"})
    assert a.status_code == 200
    r = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"})
    assert r.status_code == 200
    c = {"admin": a.json()["token"], "rest": r.json()["token"], "rid": r.json()["restaurant"]["id"],
         "reqs": [], "test_rest": None}
    ov = requests.get(f"{API}/staff/overview", headers=h(c["rest"])).json()
    c["menu"], c["tables"] = ov["menu"], ov["tables"]
    yield c
    for rq in c["reqs"]:
        requests.patch(f"{API}/staff/requests/{rq}", json={"status": "cancelled"}, headers=h(c["rest"]))
    if c["test_rest"]:
        rid, code = c["test_rest"]
        requests.post(f"{API}/admin/restaurants/{rid}/delete", json={"restaurant_code": code}, headers=h(c["admin"]))


def _item(c, kind, name=None):
    cats = {x["id"]: x["kind"] for x in c["menu"]["categories"]}
    for i in c["menu"]["items"]:
        if cats.get(i["category_id"]) == kind and i["available"] and not i.get("sold_out") and (name is None or i["name"] == name):
            return i
    pytest.skip(f"no {kind} item")


def test_demo_has_kids_category_with_items(ctx):
    kids = [x for x in ctx["menu"]["categories"] if x["kind"] == "kids"]
    assert kids, "no kids category"
    names = {i["name"] for i in ctx["menu"]["items"] if i["category_id"] in {k["id"] for k in kids}}
    assert {"Mini cheeseburger", "Buttered pasta"} <= names
    for i in ctx["menu"]["items"]:
        if i["name"] in ("Mini cheeseburger", "Buttered pasta"):
            assert not i["image_url"]


def test_kids_only_order_is_food(ctx):
    k = _item(ctx, "kids")
    r = requests.post(f"{API}/staff/requests", headers=h(ctx["rest"]),
                      json={"type": "order", "table_id": ctx["tables"][0]["id"], "items": [{"item_id": k["id"], "quantity": 2}], "note": "TEST_kids"})
    assert r.status_code == 200, r.text
    d = r.json(); ctx["reqs"].append(d["id"])
    assert d["category"] == "food"
    assert d["items"][0]["kind"] == "kids" and d["items"][0]["quantity"] == 2
    lst = requests.get(f"{API}/staff/requests", params={"category": "food"}, headers=h(ctx["rest"])).json()
    assert any(x["id"] == d["id"] for x in lst)


def test_mixed_kids_drink_order_is_food(ctx):
    k, dr = _item(ctx, "kids"), _item(ctx, "drink")
    r = requests.post(f"{API}/staff/requests", headers=h(ctx["rest"]),
                      json={"type": "order", "table_id": ctx["tables"][0]["id"],
                            "items": [{"item_id": k["id"], "quantity": 1}, {"item_id": dr["id"], "quantity": 1}]})
    assert r.status_code == 200
    ctx["reqs"].append(r.json()["id"])
    assert r.json()["category"] == "food"


def test_drink_only_order_is_drinks(ctx):
    dr = _item(ctx, "drink")
    r = requests.post(f"{API}/staff/requests", headers=h(ctx["rest"]),
                      json={"type": "order", "table_id": ctx["tables"][0]["id"], "items": [{"item_id": dr["id"], "quantity": 1}]})
    assert r.status_code == 200
    ctx["reqs"].append(r.json()["id"])
    assert r.json()["category"] == "drinks"


def test_create_restaurant_with_kids_and_category_kinds(ctx):
    r = requests.post(f"{API}/admin/restaurants", headers=h(ctx["admin"]), json={
        "name": "TEST_KidsResto", "currency": "EUR",
        "categories": [{"name": "Mains", "kind": "food"}, {"name": "Kids", "kind": "kids"}, {"name": "Wine", "kind": "drink"}]})
    assert r.status_code == 200, r.text
    rid, code = r.json()["restaurant"]["id"], r.json()["credentials"]["restaurant_code"]
    ctx["test_rest"] = (rid, code)
    m = requests.get(f"{API}/admin/restaurants/{rid}/menu", headers=h(ctx["admin"])).json()
    assert {c["name"]: c["kind"] for c in m["categories"]} == {"Mains": "food", "Kids": "kids", "Wine": "drink"}
    # POST category kind kids
    c = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(ctx["admin"]), json={"name": "TEST_Little ones", "kind": "kids"})
    assert c.status_code == 200 and c.json()["kind"] == "kids"
    # invalid kind rejected
    bad = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(ctx["admin"]), json={"name": "X", "kind": "dessert"})
    assert bad.status_code == 422
    # PUT keeps kids
    u = requests.put(f"{API}/admin/categories/{c.json()['id']}", headers=h(ctx["admin"]), json={"name": "TEST_Kids2", "kind": "kids"})
    assert u.status_code == 200 and u.json()["kind"] == "kids"
