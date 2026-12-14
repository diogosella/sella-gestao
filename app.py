"""Vercel's WSGI entrypoint; static UI files are served separately by its CDN."""
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / 'backend'))
from backend.app import create_app

if os.getenv('VERCEL') == '1':
    os.environ['APP_ENV'] = 'production'

app = create_app()
