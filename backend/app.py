"""Sella API: server-side Auth sessions, CSRF protection and Supabase persistence."""
import base64
from datetime import date, datetime
from hashlib import sha256
from hmac import compare_digest, new as hmac_new
import json
import os
from pathlib import Path
import re
import secrets
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException
from gateway import ApiError, Gateway

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / '.env')
TZ = ZoneInfo('America/Sao_Paulo')
MAX_REQUEST = 256 * 1024
REMEMBER_SESSION_SECONDS = 30 * 24 * 60 * 60
METHODS = {'pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'bank_slip'}


def text(data, key, limit, optional=False):
    value = data.get(key, '')
    if not isinstance(value, str) or len(value.strip()) > limit or (not optional and not value.strip()):
        raise ApiError('Confira o campo ' + key + '.')
    return value.strip()


def integer(value, minimum=1):
    try:
        if isinstance(value, bool) or not re.fullmatch(r'[0-9]+', str(value)):
            raise ValueError()
        result = int(value)
        if result < minimum or result > 9007199254740991:
            raise ValueError()
        return result
    except (ValueError, TypeError, OverflowError):
        raise ApiError('Identificador ou versão inválidos.') from None


def uid(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ApiError('Identificador inválido.') from None


def member_billing_data(data):
    phone = text(data, 'tel', 20)
    if not re.fullmatch(r'[0-9()+ .-]{10,20}', phone) or not 10 <= len(re.sub(r'\D', '', phone)) <= 15:
        raise ApiError('Informe um telefone válido com DDD.')
    subscription = text(data, 'subscription', 20)
    payment_day = integer(data.get('paymentDate'))
    if payment_day > 31 or subscription not in {'monthly', 'quarterly', 'yearly'}:
        raise ApiError('Confira a periodicidade e o dia de pagamento (1 a 31).')
    return {'tel': phone, 'subscription': subscription, 'paymentDate': payment_day}


def member_data(data):
    limits = {'name': 100, 'email': 255, 'cpf': 14, 'cep': 9, 'street': 255,
        'housenum': 10, 'district': 255, 'city': 100, 'birth': 10, 'registerDate': 10}
    out = {key: text(data, key, limit) for key, limit in limits.items()}
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', out['email']):
        raise ApiError('Informe um e-mail válido.')
    if not re.fullmatch(r'(\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})', out['cpf']):
        raise ApiError('Informe um CPF com 11 dígitos.')
    if not re.fullmatch(r'\d{5}-?\d{3}', out['cep']):
        raise ApiError('Informe um CEP com 8 dígitos.')
    out['cpf'], out['cep'] = re.sub(r'\D', '', out['cpf']), re.sub(r'\D', '', out['cep'])
    try:
        birth = date.fromisoformat(out['birth'])
        registered = date.fromisoformat(out['registerDate'])
        out['birth'], out['registerDate'] = birth.isoformat(), registered.isoformat()
        if birth > datetime.now(TZ).date():
            raise ValueError()
    except ValueError:
        raise ApiError('Informe datas válidas. O nascimento não pode ser futuro.') from None
    return {**out, **member_billing_data(data)}


def class_data(data):
    out = {'id': uid(data.get('id')), 'title': text(data, 'title', 100), 'notes': text(data, 'notes', 500, True),
        'version': integer(data.get('version', 0), 0)}
    try:
        start, end = [datetime.fromisoformat(data[key].replace('Z', '+00:00')) for key in ('start', 'end')]
        if start.tzinfo is None or end.tzinfo is None or end <= start or start.astimezone(TZ).date() != end.astimezone(TZ).date():
            raise ValueError()
    except (ValueError, TypeError, KeyError, AttributeError):
        raise ApiError('A aula deve começar e terminar no mesmo dia, com término depois do início.') from None
    out.update(start=start.isoformat(), end=end.isoformat())
    return out


def create_app(gateway=None, config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(MAX_CONTENT_LENGTH=MAX_REQUEST, APP_ENV=os.getenv('APP_ENV', 'development'),
        APP_ORIGIN=os.getenv('APP_ORIGIN', 'http://localhost:5173').rstrip('/'), APP_SECRET=os.getenv('APP_SECRET', ''))
    app.config.update(config or {})
    if gateway is None:
        if len(app.config['APP_SECRET']) < 32:
            raise RuntimeError('Configure APP_SECRET no backend/.env antes de iniciar a API.')
        gateway = Gateway(os.getenv('SUPABASE_URL', ''), os.getenv('SUPABASE_SECRET_KEY', ''),
            os.getenv('SUPABASE_PUBLISHABLE_KEY', ''), os.getenv('SUPABASE_STORAGE_BUCKET', 'sella-comprovantes'))
    if app.config['APP_ENV'] == 'production' and not app.config['APP_ORIGIN'].startswith('https://'):
        raise RuntimeError('Produção exige APP_ORIGIN com HTTPS.')
    app.extensions['sella_gateway'] = gateway

    def token_hash():
        token = request.cookies.get('sella_session', '')
        if not token or len(token) > 128:
            return None
        return sha256(token.encode()).hexdigest()

    @app.before_request
    def protect():
        if not request.path.startswith('/api/'):
            return
        if request.method not in ('GET', 'HEAD', 'OPTIONS'):
            if request.headers.get('Origin') != app.config['APP_ORIGIN'] or request.headers.get('X-Sella-Request') != '1':
                raise ApiError('Origem da requisição não permitida.', 403)
            if request.is_json and not isinstance(request.get_json(), dict):
                raise ApiError('Envie um objeto com os dados da operação.')
        if request.path in ('/api/health', '/api/auth/login'):
            return
        hashed = token_hash()
        g.identity = gateway.session('get', {'hash': hashed}) if hashed else None
        if request.path == '/api/auth/session':
            return
        if not g.identity:
            raise ApiError('Entre na sua conta para continuar.', 401)
        if request.method not in ('GET', 'HEAD', 'OPTIONS') and not compare_digest(request.headers.get('X-CSRF-Token', '').encode(), g.identity['csrf'].encode()):
            raise ApiError('A sessão mudou. Atualize a página e tente novamente.', 403)

    @app.after_request
    def headers(response):
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
            response.headers['X-Content-Type-Options'] = 'nosniff'
            response.headers['Referrer-Policy'] = 'no-referrer'
        elif request.path in ('/sw.js', '/manifest.webmanifest') or response.mimetype == 'text/html':
            # Revalidate the entry point and worker so installed clients receive updates.
            response.headers['Cache-Control'] = 'no-cache'
            response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    @app.errorhandler(ApiError)
    def api_error(error):
        response = jsonify(error=error.message)
        response.status_code = error.status
        if error.status == 401:
            response.delete_cookie('sella_session', path='/api', samesite='Lax')
        return response

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error='Requisição muito grande. O limite é 256 KB.' if error.code == 413 else 'Requisição inválida.'), error.code

    @app.errorhandler(Exception)
    def unexpected_error(_error):
        app.logger.error('Falha interna na API; conteúdo da requisição não registrado.')
        return jsonify(error='Não foi possível concluir a operação. Tente novamente.'), 500

    @app.get('/api/health')
    def health():
        return jsonify(status='ok')

    @app.get('/api/auth/session')
    def session():
        return jsonify(user={'id': g.identity['id'], 'email': g.identity['email']} if g.identity else None,
            csrf=g.identity['csrf'] if g.identity else None)

    @app.post('/api/auth/login')
    def login():
        if not request.is_json:
            raise ApiError('Requisição inválida.')
        data = request.get_json()
        if not isinstance(data, dict):
            raise ApiError('Requisição inválida.')
        remember = data.get('remember', False)
        if not isinstance(remember, bool):
            raise ApiError('Informe uma opção válida para lembrar o acesso.')
        email, password = text(data, 'email', 255).lower(), text(data, 'password', 1024)
        # Preserve password whitespace: it is part of the credential.
        password = data['password']
        keys = [hmac_new(app.config['APP_SECRET'].encode(), value.encode(), 'sha256').hexdigest()
            for value in ('ip:' + str(request.remote_addr), 'email:' + email)]
        for key in keys:
            if not gateway.session('throttle', {'key': key})['allowed']:
                raise ApiError('Muitas tentativas. Aguarde 15 minutos e tente novamente.', 429)
        provider, user = gateway.password_login(email, password)
        try:
            part = provider['access_token'].split('.')[1]
            claims = json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4)))
            provider_id = uid(claims['session_id'])
        except (KeyError, ValueError, TypeError):
            raise ApiError('Não foi possível validar o acesso.', 503) from None
        raw, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        identity = gateway.session('create', {'hash': sha256(raw.encode()).hexdigest(), 'user_id': uid(user['id']),
            'provider_session_id': provider_id, 'csrf': csrf, 'remember': remember})
        if not identity:
            raise ApiError('Esta conta não tem acesso ao estúdio.', 403)
        for key in keys:
            gateway.session('throttle_clear', {'key': key})
        old_hash = token_hash()
        if old_hash:
            gateway.session('delete', {'hash': old_hash})
        response = jsonify(user={'id': identity['id'], 'email': identity['email']}, csrf=identity['csrf'])
        response.set_cookie('sella_session', raw, max_age=REMEMBER_SESSION_SECONDS if remember else None, path='/api', httponly=True,
            secure=app.config['APP_ENV'] == 'production', samesite='Lax')
        return response

    @app.post('/api/auth/logout')
    def logout():
        gateway.session('delete', {'hash': token_hash()})
        response = jsonify(ok=True)
        response.delete_cookie('sella_session', path='/api', samesite='Lax')
        return response

    def operation(action, data, attachment=None):
        request_id = uid(request.headers.get('Idempotency-Key'))
        fingerprint_data = {**data, 'receipt': {k: v for k, v in attachment.items() if k not in ('id', 'key')} if attachment else None}
        fingerprint = sha256(json.dumps({'action': action, 'data': fingerprint_data}, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        cached = gateway.api('request_get', g.identity['id'], request_id=request_id, fingerprint=fingerprint)
        return request_id, fingerprint, cached

    def write(action, data):
        request_id, fingerprint, cached = operation(action, data)
        return cached if cached is not None else gateway.api(action, g.identity['id'], data, request_id, fingerprint)

    @app.get('/api/state')
    def state():
        return jsonify(gateway.api('state', g.identity['id']))

    @app.get('/api/members')
    def members():
        return jsonify(gateway.api('state', g.identity['id'])['members'])

    @app.post('/api/create')
    def create_member():
        return jsonify(write('member_create', member_data(request.form))), 201

    @app.patch('/api/members/<int:member_id>')
    def update_member(member_id):
        data = request.get_json()
        return jsonify(write('member_update', {**member_billing_data(data),
            'id': integer(member_id), 'version': integer(data.get('version'))}))

    @app.post('/api/tasks')
    def create_task():
        return jsonify(write('task_create', {'text': text(request.get_json(), 'text', 180)})), 201

    @app.route('/api/tasks/<int:item_id>', methods=['PATCH', 'DELETE'])
    def task(item_id):
        data = request.get_json()
        out = {'id': item_id, 'version': integer(data.get('version'))}
        action = 'task_delete'
        if request.method == 'PATCH':
            if not isinstance(data.get('done'), bool):
                raise ApiError('Informe se a tarefa está concluída.')
            out['done'], action = data['done'], 'task_update'
        return jsonify(write(action, out))

    @app.put('/api/classes/<item_id>')
    def save_class(item_id):
        data = {**request.get_json(), 'id': uid(item_id)}
        return jsonify(write('class_save', class_data(data)))

    @app.delete('/api/classes/<item_id>')
    def delete_class(item_id):
        return jsonify(write('class_delete', {'id': uid(item_id), 'version': integer(request.get_json().get('version'))}))

    def payment_key(data, member_id, month):
        if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month) or month.startswith('0000'):
            raise ApiError('Mês de referência inválido.')
        return {'memberId': integer(member_id), 'month': month, 'version': integer(data.get('version', 0), 0)}

    @app.post('/api/payments/<int:member_id>/<month>')
    def confirm_payment(member_id, month):
        data = request.get_json() if request.is_json else request.form
        if request.files or any(key in data for key in ('file', 'receipt')):
            raise ApiError('O envio de comprovantes não está disponível.')
        out = payment_key(data, member_id, month)
        method = data.get('method')
        if method not in METHODS:
            raise ApiError('Selecione o método de pagamento.')
        # Preserve historical attachments; never delete files while editing a payment.
        out.update(method=method, keepReceipt=True)
        return jsonify(write('payment_confirm', out))

    @app.post('/api/payments/<int:member_id>/<month>/undo')
    def undo_payment(member_id, month):
        return jsonify(write('payment_undo', payment_key(request.get_json(), member_id, month)))

    @app.get('/')
    @app.get('/<path:path>')
    def frontend(path='index.html'):
        if path.startswith('api/'):
            raise ApiError('Rota não encontrada.', 404)
        dist = BASE_DIR.parent / 'my-app' / 'dist'
        if not (dist / path).resolve().is_relative_to(dist.resolve()):
            raise ApiError('Rota não encontrada.', 404)
        if path in ('sw.js', 'manifest.webmanifest', 'offline.html') and not (dist / path).is_file():
            raise ApiError('Arquivo do aplicativo indisponível.', 404)
        response = send_from_directory(dist, path if (dist / path).is_file() else 'index.html')
        if path == 'manifest.webmanifest':
            response.mimetype = 'application/manifest+json'
        return response

    return app


if __name__ == '__main__':
    create_app().run(host='127.0.0.1', port=5153, debug=False)
