import json
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import get_settings
from .db import engine
from .routers import assistant, auth, documents, finance, misc, resources, users

settings = get_settings()
settings.validate_for_runtime()

log = logging.getLogger("eos")
logging.basicConfig(level=logging.INFO, format="%(message)s")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
}
UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}

app = FastAPI(title="Executive OS API", version="0.1.0",
              docs_url=None if settings.is_prod else "/api/docs",
              openapi_url=None if settings.is_prod else "/api/openapi.json", redoc_url=None)

app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["content-type", "x-requested-with"])


@app.middleware("http")
async def guard(request: Request, call_next):
    rid = uuid.uuid4().hex[:12]
    start = time.perf_counter()
    if request.method in UNSAFE and request.url.path.startswith("/api/"):
        # CSRF defence in depth (cookie is SameSite=Lax): custom header + Origin allow-list.
        origin = request.headers.get("origin")
        if request.headers.get("x-requested-with") != "eos" or (origin and origin not in settings.cors_list):
            return JSONResponse({"detail": "CSRF check failed"}, status_code=403, headers=SECURITY_HEADERS)
    response = await call_next(request)
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    if settings.cookie_secure:
        response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
    response.headers["X-Request-ID"] = rid
    log.info(json.dumps({"rid": rid, "method": request.method, "path": request.url.path,
                         "status": response.status_code, "ms": round((time.perf_counter() - start) * 1000, 1)}))
    return response


@app.get("/healthz", include_in_schema=False)
def healthz():
    return {"status": "ok"}


@app.get("/readyz", include_in_schema=False)
def readyz():
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        return JSONResponse({"status": "database_unavailable"}, status_code=503)
    return {"status": "ready"}


API = "/api/v1"
for r in (auth.router, users.router, misc.router, finance.router, documents.router, assistant.router, *resources.routers):
    app.include_router(r, prefix=API)
