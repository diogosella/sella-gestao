import base64
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import create_app
from gateway import ApiError

ADMIN = '00000000-0000-4000-8000-000000000001'
SID = '00000000-0000-4000-8000-000000000002'
IDENTITY = {'id': ADMIN, 'email': 'admin@teste.invalid', 'csrf': 'csrf-teste'}


class FakeGateway:
    def __init__(self):
        self.calls, self.uploads = [], []
        self.sessions = {sha256(b'valid').hexdigest(): IDENTITY}
        self.allowed, self.fail_upload, self.fail_write = True, False, False
        self.session_creations = []

    def session(self, action, data):
        if action == 'throttle': return {'allowed': self.allowed}
        if action == 'create':
            self.session_creations.append(data.copy())
            identity = {**IDENTITY, 'csrf': data['csrf']}
            self.sessions[data['hash']] = identity
            return identity
        if action == 'delete': self.sessions.pop(data['hash'], None); return {}
        return self.sessions.get(data.get('hash'))

    def password_login(self, email, password):
        if password != 'Senha-de-teste': raise ApiError('E-mail ou senha inválidos.', 401)
        claim = base64.urlsafe_b64encode(json.dumps({'session_id': SID}).encode()).decode().rstrip('=')
        return {'access_token': 'header.' + claim + '.signature'}, {'id': ADMIN}

    def api(self, action, actor, data=None, request_id=None, fingerprint=''):
        self.calls.append((action, actor, data, request_id, fingerprint))
        if action == 'request_get': return None
        if self.fail_write: raise ApiError('Não foi possível concluir a operação.', 503)
        if action == 'state': return {'members': [], 'classes': [], 'tasks': [], 'payments': {}}
        return {'ok': True}

    def upload(self, key, content, mime):
        if self.fail_upload: raise ApiError('Não foi possível enviar o arquivo.', 503)
        self.uploads.append((key, content, mime))


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.gateway = FakeGateway()
        self.app = create_app(self.gateway, {'TESTING': True, 'APP_SECRET': 'x' * 48,
            'APP_ORIGIN': 'http://localhost:5173', 'APP_ENV': 'development'})
        self.client = self.app.test_client()
        self.headers = {'Origin': 'http://localhost:5173', 'X-Sella-Request': '1',
            'X-CSRF-Token': 'csrf-teste', 'Idempotency-Key': str(uuid4())}

    def authenticate(self): self.client.set_cookie('sella_session', 'valid', path='/api')

    def test_pwa_assets_are_public_correctly_typed_and_revalidated(self):
        with TemporaryDirectory() as directory:
            base = Path(directory)
            dist = base / 'my-app' / 'dist'
            dist.mkdir(parents=True)
            (dist / 'index.html').write_text('<!doctype html><html lang="pt-BR"></html>', encoding='utf-8')
            (dist / 'sw.js').write_text('// worker', encoding='utf-8')
            (dist / 'manifest.webmanifest').write_text('{"lang":"pt-BR"}', encoding='utf-8')
            (dist / 'offline.html').write_text('<!doctype html><h1>Sem conexão</h1>', encoding='utf-8')
            with patch('app.BASE_DIR', base / 'backend'):
                for path, mime in [('/sw.js', 'javascript'), ('/manifest.webmanifest', 'application/manifest+json'), ('/agenda', 'text/html'), ('/offline.html', 'text/html')]:
                    response = self.client.get(path)
                    self.assertEqual(response.status_code, 200)
                    self.assertIn(mime, response.mimetype)
                    self.assertEqual(response.headers['Cache-Control'], 'no-cache')
                    response.close()
                (dist / 'sw.js').unlink()
                (dist / 'manifest.webmanifest').unlink()
                for path in ['/sw.js', '/manifest.webmanifest']:
                    self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.gateway.calls, [], 'arquivos públicos não podem consultar dados do estúdio')

    def test_anonymous_cannot_access_any_data_module(self):
        for path in ['/api/state', '/api/members', '/api/receipts/' + SID]:
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.post('/api/tasks', json={'text': 'Teste'}, headers=self.headers).status_code, 401)
        self.assertEqual(self.client.patch('/api/members/1', json={}, headers=self.headers).status_code, 401)
        self.assertEqual(len(self.gateway.calls), 0)

    def test_member_edit_validates_csrf_fields_and_version_before_writing(self):
        self.authenticate()
        data = {'tel': ' (11) 98888-7777 ', 'subscription': 'quarterly', 'paymentDate': 29, 'version': 2}
        path = '/api/members/1'
        self.assertEqual(self.client.patch(path, json=data, headers={**self.headers, 'X-CSRF-Token': 'incorreto'}).status_code, 403)
        for invalid in ({'tel': '123'}, {'subscription': 'unknown'}, {'paymentDate': 32}, {'version': 0}):
            self.assertEqual(self.client.patch(path, json={**data, **invalid}, headers=self.headers).status_code, 400)
        self.assertEqual(self.gateway.calls, [])
        response = self.client.patch(path, json={**data, 'name': 'Ignorado'}, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        action, actor, payload, request_id, fingerprint = self.gateway.calls[-1]
        self.assertEqual((action, actor), ('member_update', ADMIN))
        self.assertEqual(payload, {**data, 'tel': data['tel'].strip(), 'id': 1})
        self.assertEqual(request_id, self.headers['Idempotency-Key'])
        self.assertEqual(len(fingerprint), 64)

    def test_invalid_cookie_is_not_accepted(self):
        self.client.set_cookie('sella_session', 'inventado', path='/api')
        self.assertEqual(self.client.get('/api/state').status_code, 401)

    def test_login_sets_opaque_httponly_cookie_without_provider_tokens(self):
        response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste'}, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertIn('HttpOnly', response.headers['Set-Cookie'])
        self.assertIn('SameSite=Lax', response.headers['Set-Cookie'])
        self.assertNotIn('access_token', response.get_data(as_text=True))
        self.assertNotIn('refresh_token', response.get_data(as_text=True))
        self.assertEqual(self.client.get('/api/state').status_code, 200)

    def test_invalid_password_does_not_create_session(self):
        response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'incorreta'}, headers=self.headers)
        self.assertEqual(response.status_code, 401)

    def test_remembered_login_uses_persistent_30_day_cookie_and_server_session(self):
        response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste', 'remember': True}, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        cookie = response.headers['Set-Cookie']
        self.assertIn('Max-Age=2592000', cookie)
        self.assertIn('HttpOnly', cookie)
        self.assertIn('SameSite=Lax', cookie)
        self.assertTrue(self.gateway.session_creations[-1]['remember'])
        self.assertNotIn('password', self.gateway.session_creations[-1])
        self.assertEqual(self.client.post('/api/auth/logout', json={}, headers={**self.headers, 'X-CSRF-Token': response.get_json()['csrf']}).status_code, 200)
        self.assertEqual(self.client.get('/api/state').status_code, 401)

    def test_normal_login_cookie_is_not_persisted_across_browser_sessions(self):
        for extra in [{}, {'remember': False}]:
            response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste', **extra}, headers=self.headers)
            self.assertEqual(response.status_code, 200)
            self.assertNotIn('Max-Age', response.headers['Set-Cookie'])
            self.assertNotIn('Expires', response.headers['Set-Cookie'])
            self.assertFalse(self.gateway.session_creations[-1]['remember'])

    def test_invalid_remember_values_are_rejected_before_authentication(self):
        for value in ['true', 1, None, {}, []]:
            response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste', 'remember': value}, headers=self.headers)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.gateway.session_creations, [])

    def test_login_throttled_before_auth_call(self):
        self.gateway.allowed = False
        response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste'}, headers=self.headers)
        self.assertEqual(response.status_code, 429)

    def test_origin_is_required_even_for_login(self):
        response = self.client.post('/api/auth/login', json={'email': 'admin@teste.invalid', 'password': 'Senha-de-teste'})
        self.assertEqual(response.status_code, 403)

    def test_csrf_is_required_for_writes(self):
        self.authenticate()
        headers = {**self.headers, 'X-CSRF-Token': 'inventado'}
        self.assertEqual(self.client.post('/api/tasks', json={'text': 'Teste'}, headers=headers).status_code, 403)
        self.assertEqual(len(self.gateway.calls), 0)

    def test_logout_revokes_local_session(self):
        self.authenticate()
        self.assertEqual(self.client.post('/api/auth/logout', json={}, headers=self.headers).status_code, 200)
        self.assertEqual(self.client.get('/api/state').status_code, 401)

    def test_invalid_member_returns_validation_error(self):
        self.authenticate()
        response = self.client.post('/api/create', data={'name': 'Teste'}, headers=self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(len(self.gateway.calls), 0)

    def test_invalid_due_date_rejected_on_server(self):
        self.authenticate()
        data = {'name': 'Teste', 'tel': '11000000000', 'email': 'teste@teste.invalid', 'birth': '1990-01-01',
            'cpf': '00000000000', 'cep': '00000000', 'street': 'Teste', 'housenum': 's/n', 'district': 'Teste',
            'city': 'Teste', 'registerDate': '2026-12-13', 'subscription': 'monthly', 'paymentDate': '99'}
        self.assertEqual(self.client.post('/api/create', data=data, headers=self.headers).status_code, 400)
        self.assertEqual(len(self.gateway.calls), 0)

    def test_malformed_json_is_a_client_error(self):
        self.authenticate()
        self.assertEqual(self.client.post('/api/tasks', json=[], headers=self.headers).status_code, 400)

    def test_class_crossing_midnight_is_rejected(self):
        self.authenticate()
        data = {'title': 'Teste', 'start': '2026-12-13T23:30:00-03:00', 'end': '2026-12-14T00:20:00-03:00', 'notes': '', 'version': 0}
        self.assertEqual(self.client.put('/api/classes/' + SID, json=data, headers=self.headers).status_code, 400)

    def test_all_payment_methods_work_without_files(self):
        self.authenticate()
        for method in ['pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'bank_slip']:
            response = self.client.post('/api/payments/1/2026-12', json={'method': method, 'version': 3}, headers=self.headers)
            self.assertEqual(response.status_code, 200)
            action, actor, data, key, fingerprint = self.gateway.calls[-1]
            self.assertEqual((action, actor), ('payment_confirm', ADMIN))
            self.assertEqual(data, {'memberId': 1, 'month': '2026-12', 'version': 3, 'method': method, 'keepReceipt': True})
            self.assertEqual(key, self.headers['Idempotency-Key'])
            self.assertEqual(len(fingerprint), 64)
        self.assertEqual(self.gateway.uploads, [])

    def test_upload_is_rejected_even_for_pix_and_arbitrary_file_fields(self):
        self.authenticate()
        for method in ['pix', 'cash']:
            response = self.client.post('/api/payments/1/2026-12', data={'method': method, 'version': '0', 'anexo': (BytesIO(b'arquivo'), 'teste.pdf')}, headers=self.headers)
            self.assertEqual(response.status_code, 400)
        for key in ['file', 'receipt']:
            response = self.client.post('/api/payments/1/2026-12', json={'method': 'pix', 'version': 0, key: {'name': 'arquivo.pdf'}}, headers=self.headers)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.gateway.calls, [])
        self.assertEqual(self.gateway.uploads, [])

    def test_editing_pix_preserves_historical_receipt_regardless_of_client_flag(self):
        self.authenticate()
        response = self.client.post('/api/payments/1/2026-12', json={'method': 'pix', 'version': 4, 'keepReceipt': False}, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(self.gateway.calls[-1][2]['keepReceipt'])
        self.assertNotIn('receipt', self.gateway.calls[-1][2])

    def test_receipt_download_route_is_disabled(self):
        self.authenticate()
        self.assertEqual(self.client.get('/api/receipts/' + SID).status_code, 404)
        self.assertEqual(self.gateway.calls, [])

    def test_invalid_payment_method_and_oversized_requests_do_not_write(self):
        self.authenticate()
        self.assertEqual(self.client.post('/api/payments/1/2026-12', json={'method': 'invalid', 'version': 0}, headers=self.headers).status_code, 400)
        response = self.client.post('/api/tasks', json={'text': 'a' * (256 * 1024)}, headers=self.headers)
        self.assertEqual(response.status_code, 413)
        self.assertIn('256 KB', response.get_json()['error'])
        self.assertEqual(self.gateway.calls, [])

    def test_missing_idempotency_key_is_rejected(self):
        self.authenticate()
        headers = {k: v for k, v in self.headers.items() if k != 'Idempotency-Key'}
        self.assertEqual(self.client.post('/api/tasks', json={'text': 'Teste'}, headers=headers).status_code, 400)

    def test_production_requires_https(self):
        with self.assertRaises(RuntimeError): create_app(self.gateway, {'APP_ENV': 'production', 'APP_ORIGIN': 'http://example.test'})


if __name__ == '__main__': unittest.main()
