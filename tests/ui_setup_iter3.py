# Creates TEST_ restaurant w/ table, items, customer + staff iPad; prints tokens as JSON. `cleanup` arg deletes it.
import json, sys, requests
from pymongo import MongoClient

url = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL=")][0]
API = url.rstrip("/") + "/api"
h = lambda t: {"Authorization": f"Bearer {t}"}
STATE = "/tmp/ui_iter3.json"
admin = requests.post(f"{API}/auth/quick/admin").json()["token"]

if len(sys.argv) > 1 and sys.argv[1] == "cleanup":
    s = json.load(open(STATE))
    for d in s["devices"]:
        requests.delete(f"{API}/admin/devices/{d}", headers=h(admin))
    env = dict(l.strip().split("=", 1) for l in open("/app/backend/.env") if "=" in l)
    db = MongoClient(env["MONGO_URL"].strip('"'))[env["DB_NAME"].strip('"')]
    print("reqs", db.requests.delete_many({"restaurant_id": s["rid"]}).deleted_count)
    db.tables.delete_many({"restaurant_id": s["rid"]}); db.menu_items.delete_many({"restaurant_id": s["rid"]})
    db.categories.delete_many({"restaurant_id": s["rid"]}); db.devices.delete_many({"restaurant_id": s["rid"]})
    print("rest", db.restaurants.delete_one({"id": s["rid"], "name": "TEST_UI Theme"}).deleted_count)
    sys.exit()

r = requests.post(f"{API}/admin/restaurants", headers=h(admin), json={"name": "TEST_UI Theme", "tagline": "TEST tagline"}).json()["restaurant"]
rid = r["id"]
requests.post(f"{API}/admin/restaurants/{rid}/tables", headers=h(admin), json={"numbers": ["3", "4"]})
tables = requests.get(f"{API}/admin/restaurants/{rid}/setup", headers=h(admin)).json()["tables"]
t3 = next(t for t in tables if t["number"] == "3")
cat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin), json={"name": "TEST_Mains", "kind": "food"}).json()
dcat = requests.post(f"{API}/admin/restaurants/{rid}/categories", headers=h(admin), json={"name": "TEST_Drinks", "kind": "drink"}).json()
item = requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin), json={"category_id": cat["id"], "name": "TEST_Burger", "description": "Juicy", "price": 12.5}).json()
requests.post(f"{API}/admin/restaurants/{rid}/items", headers=h(admin), json={"category_id": dcat["id"], "name": "TEST_Cola", "price": 3})
cust = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "customer", "table_id": t3["id"]}).json()
staff = requests.post(f"{API}/admin/restaurants/{rid}/devices", headers=h(admin), json={"kind": "staff"}).json()
cust_tok = requests.post(f"{API}/devices/pair", json={"code": cust["pair_code"]}).json()["token"]
staff_tok = requests.post(f"{API}/devices/pair", json={"code": staff["pair_code"]}).json()["token"]
rest_tok = requests.post(f"{API}/auth/quick/restaurant", json={"restaurant_code": r["code"]}).json()["token"]
s = dict(rid=rid, code=r["code"], item=item["id"], t3=t3["id"], devices=[cust["id"], staff["id"]],
         cust_tok=cust_tok, staff_tok=staff_tok, rest_tok=rest_tok, admin=admin)
json.dump(s, open(STATE, "w"))
print(json.dumps(s))
