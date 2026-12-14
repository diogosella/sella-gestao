"""Fictitious members for the explicitly isolated SQLite demonstration database."""
from datetime import date
from pathlib import Path

from legacy_demo import Members, PaymentMethod, db

DEMO_DATABASE = Path(__file__).resolve().parent / 'instance' / 'sella-demo.sqlite3'
DEMO_MEMBERS = [
    ('Ana Martins', 'ana.martins', 'monthly', '5', '1990-03-14'),
    ('Bruno Costa', 'bruno.costa', 'monthly', '10', '1985-07-22'),
    ('Carla Lima', 'carla.lima', 'monthly', '15', '1994-11-08'),
    ('Diego Alves', 'diego.alves', 'monthly', '20', '1988-02-17'),
    ('Elisa Rocha', 'elisa.rocha', 'monthly', '25', '1997-09-03'),
    ('Felipe Santos', 'felipe.santos', 'monthly', '31', '1982-05-19'),
    ('João Pereira', 'joao.pereira', 'monthly', '1', '1992-12-11'),
    ('Márcia Oliveira', 'marcia.oliveira', 'monthly', '12', '1978-04-26'),
    ('Luísa Ferreira', 'luisa.ferreira', 'quarterly', '10', '1991-08-15'),
    ('Rafael Souza', 'rafael.souza', 'quarterly', '20', '1986-01-30'),
    ('Sofia Ribeiro', 'sofia.ribeiro', 'yearly', '5', '1995-06-09'),
    ('Tiago Almeida', 'tiago.almeida', 'yearly', '25', '1980-10-21'),
]


def seed_demo_members():
    actual = db.engine.url
    if actual.get_backend_name() != 'sqlite' or Path(actual.database).resolve() != DEMO_DATABASE:
        raise RuntimeError('Os dados fictícios só podem ser criados na base sella-demo.sqlite3.')

    inserted = 0
    try:
        for index, (name, email_name, subscription, payment_day, birth) in enumerate(DEMO_MEMBERS, start=1):
            email = f'{email_name}@teste.invalid'
            if Members.query.filter_by(email=email).first() is not None:
                continue
            member_id = 900000 + index
            if db.session.get(Members, member_id) is not None:
                raise RuntimeError('Identificador reservado de demonstração já está em uso. Nenhum cadastro foi alterado.')
            db.session.add(Members(
                id=member_id,
                name=f'{name} (teste)',
                tel=f'1100000{index:04d}',
                email=email,
                birth=date.fromisoformat(birth),
                cpf=f'{index:011d}',
                street='Rua de Teste',
                housenum=str(100 + index),
                district='Bairro Fictício',
                city='Cidade de Teste',
                cep='00000000',
                registerDate=date.today(),
                paymentDay=payment_day,
                subscription=PaymentMethod[subscription],
            ))
            inserted += 1
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return inserted
