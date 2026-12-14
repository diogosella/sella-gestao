"""Checks the actual WSGI entrypoint without credentials or external requests."""
import importlib.util
import os
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

from test_api import FakeGateway


class VercelTests(unittest.TestCase):
    def test_entrypoint_forces_secure_production_auth_on_vercel(self):
        root = Path(__file__).resolve().parents[2]
        spec = importlib.util.spec_from_file_location('sella_vercel_entrypoint_test', root / 'app.py')
        module = importlib.util.module_from_spec(spec)
        gateway = FakeGateway()
        environment = {'VERCEL': '1', 'APP_ENV': 'development', 'APP_ORIGIN': 'https://sella.teste.invalid', 'APP_SECRET': 'x' * 48}
        with patch.object(sys, 'path', [str(root), *sys.path]), patch.dict(os.environ, environment), patch('backend.app.Gateway', return_value=gateway):
            spec.loader.exec_module(module)
        self.assertEqual(module.app.config['APP_ENV'], 'production')
        client = module.app.test_client()
        self.assertEqual(client.get('/api/health').status_code, 200)
        self.assertEqual(client.get('/api/state').status_code, 401)
        response = client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste'},
            headers={'Origin': 'https://sella.teste.invalid', 'X-Sella-Request': '1'})
        self.assertEqual(response.status_code, 200)
        cookie = response.headers['Set-Cookie']
        self.assertIn('Secure', cookie)
        self.assertIn('HttpOnly', cookie)
        self.assertIn('Path=/api', cookie)
        self.assertEqual(client.get('/api/state').status_code, 200)
        denied = client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste'},
            headers={'Origin': 'https://outro.teste.invalid', 'X-Forwarded-Host': 'sella.teste.invalid', 'X-Sella-Request': '1'})
        self.assertEqual(denied.status_code, 403)

    def test_deployment_routes_keep_api_and_pwa_separate(self):
        import json
        root = Path(__file__).resolve().parents[2]
        config = json.loads((root / 'vercel.json').read_text(encoding='utf-8'))
        self.assertEqual(config['framework'], 'flask')
        self.assertEqual(config['outputDirectory'], 'public')
        self.assertTrue((root / 'app.py').is_file())
        sources = {rule['source'] for rule in config['rewrites']}
        self.assertEqual(sources, {'/', '/members', '/create', '/agenda', '/payments'})
        self.assertTrue(all(rule['destination'] == '/index.html' for rule in config['rewrites']))
        self.assertNotIn('/api/(.*)', sources)
        self.assertNotIn('/sw.js', sources)
        exclusions = config['functions']['app.py']['excludeFiles']
        self.assertEqual(config['functions']['app.py']['includeFiles'], 'my-app/dist/**')
        for pattern in ['backend/instance/**', '**/.env', '**/.env.*', 'my-app/**']:
            self.assertIn(pattern, exclusions)

    def test_packaged_frontend_works_when_the_cdn_falls_back_to_flask(self):
        import json
        from fnmatch import fnmatchcase
        from tempfile import TemporaryDirectory
        import app as api
        root = Path(__file__).resolve().parents[2]
        include = json.loads((root / 'vercel.json').read_text(encoding='utf-8'))['functions']['app.py']['includeFiles']
        artifacts = {
            'my-app/dist/index.html': '<!doctype html><html lang="pt-BR"><div id="root"></div></html>',
            'my-app/dist/assets/application.js': 'console.log("Sella")',
            'my-app/dist/manifest.webmanifest': '{"short_name":"Sella"}',
            'my-app/dist/sw.js': '// worker',
            'my-app/dist/offline.html': '<!doctype html><h1>Sem conexão</h1>',
            'backend/.env': 'NAO_EMPACOTAR=segredo-ficticio',
            'my-app/src/main.tsx': 'NAO_EMPACOTAR',
        }
        with TemporaryDirectory() as directory:
            bundle = Path(directory)
            for name, content in artifacts.items():
                if fnmatchcase(name, include):
                    target = bundle / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_text(content, encoding='utf-8')
            self.assertFalse((bundle / 'backend/.env').exists())
            self.assertFalse((bundle / 'my-app/src/main.tsx').exists())
            gateway = FakeGateway()
            application = api.create_app(gateway, {'TESTING': True})
            with patch.object(api, 'BASE_DIR', bundle / 'backend'):
                for path, expected in [('/', 'id="root"'), ('/index.html', 'id="root"'), ('/members', 'id="root"'),
                    ('/agenda?date=2026-12-14', 'id="root"'), ('/assets/application.js', 'Sella'),
                    ('/manifest.webmanifest', 'short_name'), ('/sw.js', 'worker'), ('/offline.html', 'Sem conexão')]:
                    response = application.test_client().get(path)
                    self.assertEqual(response.status_code, 200, path)
                    self.assertIn(expected, response.get_data(as_text=True))
                    response.close()
            self.assertEqual(gateway.calls, [])


if __name__ == '__main__': unittest.main()
