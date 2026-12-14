"""Run an isolated, persistent demo backend without requiring MySQL."""
import argparse
import os
from pathlib import Path
import sys

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))
DATABASE = BASE_DIR / 'instance' / 'sella-demo.sqlite3'
DATABASE.parent.mkdir(parents=True, exist_ok=True)
os.environ['DATABASE_URL'] = 'sqlite:///' + DATABASE.as_posix()

from legacy_demo import app, db, Members  # noqa: E402
from demo_data import seed_demo_members  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description='Inicia o backend com alunos fictícios em uma base separada.')
    parser.add_argument('--seed-only', action='store_true', help='Cria os dados de teste sem iniciar o servidor.')
    parser.add_argument('--port', type=int, default=5153, help='Porta da API de demonstração (padrão: 5153).')
    args = parser.parse_args()
    with app.app_context():
        db.create_all()
        added = seed_demo_members()
        print(f'Base de demonstração: {DATABASE}', flush=True)
        print(f'Alunos adicionados: {added}. Total na base: {Members.query.count()}.', flush=True)
    if not args.seed_only:
        print('MODO DE TESTE: dados fictícios, banco MySQL original não utilizado.', flush=True)
        app.run(host='127.0.0.1', port=args.port, debug=False, use_reloader=False)


if __name__ == '__main__':
    main()
