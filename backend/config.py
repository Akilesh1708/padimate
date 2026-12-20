import os
from dotenv import load_dotenv
# Load backend/.env by absolute path so configuration (incl. DATABASE_URL)
# is identical no matter which directory the server is launched from.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env'))

_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
# Absolute SQLite path anchored to backend/instance, so the SAME database
# file is used no matter which directory the server is launched from.
# (A relative URI resolves against Flask's instance folder, which for a
# __main__ launch follows the caller's cwd - silently switching databases.)
_DEFAULT_DB = 'sqlite:///' + os.path.join(_BACKEND_DIR, 'instance', 'cognitive_analyzer.db').replace(os.sep, '/')


_DB_URL = os.getenv('DATABASE_URL', _DEFAULT_DB)
if _DB_URL.startswith('postgres://'):
    _DB_URL = 'postgresql+psycopg2://' + _DB_URL[len('postgres://'):]
elif _DB_URL.startswith('postgresql://'):
    _DB_URL = 'postgresql+psycopg2://' + _DB_URL[len('postgresql://'):]


class Config:
    SECRET_KEY = os.getenv('SECRET_KEY', 'cognitive-learning-analyzer-secret-key-2024')
    SQLALCHEMY_DATABASE_URI = _DB_URL
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', 'jwt-secret-key-2024')
    JWT_ACCESS_TOKEN_EXPIRES = int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES', '86400'))
