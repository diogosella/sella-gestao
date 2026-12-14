"""Supabase HTTP gateway. Credentials and provider tokens never reach the browser."""
import json
from hashlib import sha256
from urllib.error import HTTPError, URLError
from urllib.request import Request, HTTPRedirectHandler, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ApiError(Exception):
    def __init__(self, message, status=400):
        self.message, self.status = message, status
        super().__init__(message)


class Gateway:
    def __init__(self, url, secret, publishable, bucket):
        if not url.startswith('https://') or not secret.startswith('sb_secret_') or not publishable.startswith('sb_publishable_'):
            raise RuntimeError('Configure as credenciais do Supabase no arquivo backend/.env.')
        self.url, self.secret, self.publishable, self.bucket = url.rstrip('/'), secret, publishable, bucket

    def request(self, path, data=None, method='POST', public=False, token=None, content_type='application/json', raw=False):
        key = self.publishable if public else self.secret
        headers = {'apikey': key, 'Authorization': 'Bearer ' + (token or key), 'Content-Type': content_type}
        body = data if isinstance(data, bytes) else json.dumps(data).encode() if data is not None else None
        req = Request(self.url + path, data=body, headers=headers, method=method)
        try:
            with build_opener(NoRedirect).open(req, timeout=20) as response:
                payload = response.read()
                return payload if raw else json.loads(payload) if payload else None
        except HTTPError as error:
            try:
                payload = json.loads(error.read())
            except (ValueError, UnicodeError):
                payload = {}
            code = (payload.get('code') or payload.get('error', '')) if isinstance(payload, dict) else ''
            if code in ('40001', '23505'):
                raise ApiError('Os dados já foram gravados ou alterados em outro acesso. Atualize e tente novamente.', 409) from None
            if code in ('Duplicate', 'KeyAlreadyExists'):
                raise ApiError('Arquivo já recebido.', 409) from None
            if code == '42501':
                raise ApiError('Esta conta não tem acesso ao estúdio.', 403) from None
            if code == 'P0002' or error.code == 404:
                raise ApiError('Registro não encontrado.', 404) from None
            if code in ('23503', '23514', '22023', '22P02', '22007', '22008'):
                raise ApiError('Confira os dados informados.', 400) from None
            if public and error.code in (400, 401, 403, 422):
                raise ApiError('E-mail ou senha inválidos, ou conta não confirmada.', 401) from None
            if error.code == 429:
                raise ApiError('Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429) from None
            raise ApiError('Não foi possível concluir a operação no servidor. Tente novamente.', 503) from None
        except (URLError, TimeoutError, OSError, ValueError):
            raise ApiError('Não foi possível conectar ao servidor. Tente novamente.', 503) from None

    def session(self, action, data):
        return self.request('/rest/v1/rpc/sella_session', {'p_action': action, 'p_data': data})

    def api(self, action, actor, data=None, request_id=None, fingerprint=''):
        return self.request('/rest/v1/rpc/sella_api', {'p_action': action, 'p_actor': actor, 'p_data': data or {},
            'p_request': request_id, 'p_fingerprint': fingerprint})

    def password_login(self, email, password):
        result = self.request('/auth/v1/token?grant_type=password', {'email': email, 'password': password}, public=True)
        user = self.request('/auth/v1/user', method='GET', public=True, token=result['access_token'])
        return result, user

    def upload(self, key, content, mime):
        try:
            return self.request('/storage/v1/object/' + self.bucket + '/' + key, content, content_type=mime)
        except ApiError as error:
            if error.status != 409:
                raise
            if sha256(self.download(key)).digest() != sha256(content).digest():
                raise ApiError('O arquivo recebido não corresponde ao comprovante. Tente novamente.', 409) from None
            return None

    def download(self, key):
        return self.request('/storage/v1/object/' + self.bucket + '/' + key, method='GET', raw=True)
