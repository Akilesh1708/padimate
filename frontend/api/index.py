import os
import sys

# Vercel serverless entrypoint: reuse the existing Flask backend (same
# app, models, routes and database) so the deployed frontend talks to
# the production DATABASE_URL instead of localhost.
_BACKEND = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'backend')
_BACKEND = os.path.normpath(_BACKEND)
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from app import app  # noqa: E402,F401
