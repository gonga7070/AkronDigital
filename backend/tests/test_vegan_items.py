# Vegan flag on menu items: create/update persistence via admin API and visibility to restaurant staff menu
import os
import pytest
import requests


def _url():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
    return url.rstrip("/")


API = f"{_url()}/api"


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"})
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="module")
def staff():
    s = requests.Session()
    r = s.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"})
    if r.status_code != 200:
        pytest.skip(f"restaurant login failed {r.status_code}")
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="module")
def ctx(admin):
    rs = admin.get(f"{API}/admin/restaurants").json()
    r = next(x for x in rs if x.get("code") == "100001")
    menu = admin.get(f"{API}/admin/restaurants/{r['id']}/menu").json()
    cat = next(c for c in menu["categories"] if c["kind"] == "food")
    created = []
    yield {"rid": r["id"], "cid": cat["id"], "created": created}
    for iid in created:
        admin.delete(f"{API}/admin/items/{iid}")


def _base(cid, **kw):
    b = {"category_id": cid, "name": "TEST_vegan_dish", "description": "t", "price": 9.5, "image_url": "",
         "available": True, "sort_order": 999}
    b.update(kw)
    return b


class TestVegan:
    def test_create_default_false(self, admin, ctx):
        r = admin.post(f"{API}/admin/restaurants/{ctx['rid']}/items", json=_base(ctx["cid"]))
        assert r.status_code == 200, r.text
        d = r.json()
        ctx["created"].append(d["id"])
        assert d["vegan"] is False
        assert "_id" not in d

    def test_create_vegan_true_and_persist(self, admin, ctx):
        r = admin.post(f"{API}/admin/restaurants/{ctx['rid']}/items", json=_base(ctx["cid"], vegan=True, name="TEST_vegan_true"))
        assert r.status_code == 200
        d = r.json()
        ctx["created"].append(d["id"])
        assert d["vegan"] is True
        menu = admin.get(f"{API}/admin/restaurants/{ctx['rid']}/menu").json()
        it = next(i for i in menu["items"] if i["id"] == d["id"])
        assert it["vegan"] is True
        ctx["vegan_id"] = d["id"]

    def test_update_toggle(self, admin, ctx):
        iid = ctx["vegan_id"]
        r = admin.put(f"{API}/admin/items/{iid}", json=_base(ctx["cid"], vegan=False, name="TEST_vegan_true"))
        assert r.status_code == 200
        assert r.json()["vegan"] is False
        r = admin.put(f"{API}/admin/items/{iid}", json=_base(ctx["cid"], vegan=True, name="TEST_vegan_true"))
        assert r.json()["vegan"] is True

    def test_staff_menu_sees_vegan(self, staff, ctx):
        r = staff.get(f"{API}/staff/overview")
        assert r.status_code == 200
        it = next(i for i in r.json()["menu"]["items"] if i["id"] == ctx["vegan_id"])
        assert it["vegan"] is True

    def test_invalid_vegan_type(self, admin, ctx):
        r = admin.post(f"{API}/admin/restaurants/{ctx['rid']}/items", json=_base(ctx["cid"], vegan="notabool"))
        assert r.status_code == 422
