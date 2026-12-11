# iPad/device system removal: device endpoints gone, setup returns only {tables}, owner tables add/delete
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


@pytest.fixture(scope="module")
def ctx():
    a = requests.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"})
    r = requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": "100001", "password": "demo-bistro-2026"})
    assert a.status_code == 200 and r.status_code == 200
    return {"admin": {"Authorization": f"Bearer {a.json()['token']}"}, "rid": r.json()["restaurant"]["id"]}


@pytest.mark.parametrize("method,path", [
    ("post", "/devices/pair"), ("get", "/device/me"), ("get", "/device/overview"), ("post", "/device/requests"),
    ("get", "/admin/restaurants/{rid}/devices"), ("post", "/admin/restaurants/{rid}/devices"),
    ("delete", "/admin/devices/x"), ("post", "/admin/devices/x/regenerate"), ("put", "/admin/devices/x"),
])
def test_device_endpoints_gone(ctx, method, path):
    res = getattr(requests, method)(f"{API}{path.format(rid=ctx['rid'])}", headers=ctx["admin"], json={"code": "ABCDEF"})
    assert res.status_code in (404, 405), res.text


def test_setup_only_tables(ctx):
    res = requests.get(f"{API}/admin/restaurants/{ctx['rid']}/setup", headers=ctx["admin"])
    assert res.status_code == 200
    d = res.json()
    assert list(d.keys()) == ["tables"]
    assert "ipad" not in res.text.lower() and "pair_code" not in res.text


def test_table_add_delete(ctx):
    res = requests.post(f"{API}/admin/restaurants/{ctx['rid']}/tables", headers=ctx["admin"], json={"numbers": ["TEST_T99"]})
    assert res.status_code == 200 and res.json()["created"] == ["TEST_T99"]
    tables = requests.get(f"{API}/admin/restaurants/{ctx['rid']}/setup", headers=ctx["admin"]).json()["tables"]
    t = next(t for t in tables if t["number"] == "TEST_T99")
    d = requests.delete(f"{API}/admin/tables/{t['id']}", headers=ctx["admin"])
    assert d.status_code == 200
    tables = requests.get(f"{API}/admin/restaurants/{ctx['rid']}/setup", headers=ctx["admin"]).json()["tables"]
    assert not any(x["number"] == "TEST_T99" for x in tables)
    assert requests.delete(f"{API}/admin/tables/{t['id']}", headers=ctx["admin"]).status_code == 404
