import os

REQUIRED = ["MONGO_URL", "DB_NAME", "JWT_SECRET", "PASSWORD_ENC_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD", "DEMO_RESTAURANT_PASSWORD"]
missing = [k for k in REQUIRED if not os.environ.get(k)]
problem = None
if missing:
    problem = "Backend is missing settings: " + ", ".join(missing)
elif "localhost" in os.environ["MONGO_URL"] or "127.0.0.1" in os.environ["MONGO_URL"]:
    problem = "MONGO_URL points to localhost. Use a MongoDB Atlas connection string."

if problem:
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    app = FastAPI()

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    async def not_configured(path: str):
        return JSONResponse({"detail": problem}, status_code=503)
else:
    from server import app
