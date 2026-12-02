"""Main FastAPI entry point for MyAPART (AptCloud) Cloud Apartment Management."""

import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routers import billings, dashboard, residents, units

app = FastAPI(
    title="MyAPART (AptCloud) REST API",
    version="1.0.0",
    description=(
        "Cloud-ready Apartment Management REST API (Units, Residents, Billings) "
        "using in-memory Python dictionaries (NO DATABASE) for AWS deployment."
    ),
)

# Configure CORS from environment variable (comma-separated or "*")
raw_origins = os.getenv("CORS_ORIGINS", "*").strip()
allowed_origins = (
    ["*"]
    if raw_origins == "*"
    else [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False if allowed_origins == ["*"] else True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Primary REST API routes under /api (documented in /docs)
for api_router in (units.router, residents.router, billings.router, dashboard.router):
    app.include_router(api_router, prefix="/api")

# Alias routes at root level (e.g., GET /units, POST /billings, PUT /billings/{id}/pay, GET /summary)
# so Use-Case paths and direct ALB health probes (/health) work seamlessly too.
for alias_router in (units.router, residents.router, billings.router, dashboard.router):
    app.include_router(alias_router, include_in_schema=False)

# Mount static frontend LAST so API routes always take priority.
serve_frontend = os.getenv("SERVE_FRONTEND", "true").strip().lower() == "true"
frontend_dir = Path(__file__).resolve().parents[2] / "frontend"

if serve_frontend and frontend_dir.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=str(frontend_dir), html=True),
        name="frontend",
    )
elif not serve_frontend:
    @app.get("/", include_in_schema=False)
    def root_info() -> dict:
        return {
            "app": "MyAPART (AptCloud) REST API",
            "docs": "/docs",
            "health": "/api/health",
        }
