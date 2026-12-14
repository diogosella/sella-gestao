"""Start the protected API with Waitress; no schema or seed operations at startup."""
import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from app import create_app
from waitress import serve

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Inicia a API protegida do Sella.')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=5153)
    args = parser.parse_args()
    serve(create_app(), host=args.host, port=args.port, threads=4, expose_tracebacks=False)
