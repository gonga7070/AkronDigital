# Setup / teardown helper for Order Desk UI tests: creates a TEST_ restaurant with tables, items and a paired customer iPad
import json, os, sys, requests

BASE = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0].rstrip("/") + "/api"
STATE = "/tmp/desk_state.json"


def admin():
    t = requests.post(f"{BASE}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}).json()["token"]
    return {"Authorization": f"Bearer {t}"}


def setup():
    h = admin()
    r = requests.post(f"{BASE}/admin/restaurants", json={"name": "TEST_T1Desk_iter4", "currency": "EUR"}, headers=h).json()
    rid, code, pw = r["restaurant"]["id"], r["credentials"]["restaurant_code"], r["credentials"]["password"]
    food = requests.post(f"{BASE}/admin/restaurants/{rid}/categories", json={"name": "TEST_Mains", "kind": "food"}, headers=h).json()
    drink = requests.post(f"{BASE}/admin/restaurants/{rid}/categories", json={"name": "TEST_Drinks", "kind": "drink"}, headers=h).json()
    burger = requests.post(f"{BASE}/admin/restaurants/{rid}/items", json={"category_id": food["id"], "name": "TEST_Burger", "price": 12}, headers=h).json()
    cola = requests.post(f"{BASE}/admin/restaurants/{rid}/items", json={"category_id": drink["id"], "name": "TEST_Cola", "price": 3}, headers=h).json()
    requests.post(f"{BASE}/admin/restaurants/{rid}/tables", json={"numbers": ["1", "2"]}, headers=h)
    setup_ = requests.get(f"{BASE}/admin/restaurants/{rid}/setup", headers=h).json()
    tables = {t["number"]: t["id"] for t in setup_["tables"]}
    dev = requests.post(f"{BASE}/admin/restaurants/{rid}/devices", json={"kind": "customer", "table_id": tables["1"], "label": "TEST_T1"}, headers=h).json()
    pair = requests.post(f"{BASE}/devices/pair", json={"code": dev["pair_code"]}).json()
    st = {"rid": rid, "code": code, "password": pw, "tables": tables, "burger": burger["id"], "cola": cola["id"],
          "device_token": pair.get("token")}
    json.dump(st, open(STATE, "w"))
    print(json.dumps(st, indent=1))


def teardown():
    st = json.load(open(STATE))
    print(requests.post(f"{BASE}/admin/restaurants/{st['rid']}/delete", json={"restaurant_code": st["code"]}, headers=admin()).json())


if __name__ == "__main__":
    {"setup": setup, "teardown": teardown}[sys.argv[1]]()
