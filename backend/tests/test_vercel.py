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
        for pattern in ['backend/instance/**', '**/.env', '**/.env.*', 'my-app/**']:
            self.assertIn(pattern, exclusions)


if __name__ == '__main__': unittest.main()
