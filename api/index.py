"""Vercel entry point for the FastAPI backend.

Vercel runs every file in api/ as a serverless function. vercel.json rewrites
/api/* to this function, and FastAPI still sees the original path (/api/health,
/api/predict, ...), so the routes in backend/main.py work unchanged.
"""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND))

from main import app  # noqa: E402,F401  (Vercel serves this ASGI app)
