-- Server-only RPCs keep PostgreSQL credentials out of the browser and the Flask configuration.
create table sella.web_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_session_id uuid not null references auth.sessions(id) on delete cascade,
  csrf text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index web_sessions_expiry_idx on sella.web_sessions (expires_at);
create table sella.login_attempts (
  key text primary key,
  started_at timestamptz not null default now(),
  attempts integer not null default 1
);
create index login_attempts_started_idx on sella.login_attempts (started_at);
create table sella.requests (
  id uuid primary key,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  fingerprint text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table sella.web_sessions enable row level security;
alter table sella.login_attempts enable row level security;
alter table sella.requests enable row level security;
create index requests_actor_idx on sella.requests (actor_id);
create index requests_created_idx on sella.requests (created_at);

grant usage on schema sella to service_role;
grant usage on schema auth to service_role;
grant select on all tables in schema sella to service_role;
grant insert, update on sella.members, sella.payments, sella.receipts, sella.classes, sella.tasks to service_role;
grant delete on sella.classes, sella.tasks to service_role;
grant insert on sella.audit_events, sella.requests to service_role;
grant insert, update, delete on sella.web_sessions, sella.login_attempts to service_role;
grant usage on all sequences in schema sella to service_role;
grant execute on all functions in schema sella to service_role;
grant select (id, user_id, not_after) on auth.sessions to service_role;
grant select (id, email, email_confirmed_at, banned_until) on auth.users to service_role;

create function public.sella_session(p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare s sella.web_sessions; n integer; answer jsonb;
begin
  if p_action = 'throttle' then
    delete from sella.login_attempts where started_at < now() - interval '1 day';
    insert into sella.login_attempts (key) values (p_data->>'key')
    on conflict (key) do update set
      attempts = case when sella.login_attempts.started_at < now() - interval '15 minutes' then 1 else sella.login_attempts.attempts + 1 end,
      started_at = case when sella.login_attempts.started_at < now() - interval '15 minutes' then now() else sella.login_attempts.started_at end
    returning attempts into n;
    return jsonb_build_object('allowed', n <= 5);
  elsif p_action = 'throttle_clear' then
    delete from sella.login_attempts where key = p_data->>'key'; return '{}'::jsonb;
  elsif p_action = 'create' then
    if not exists (select 1 from sella.administrator a join auth.users u on u.id = a.auth_user_id
      join auth.sessions provider_session on provider_session.user_id = u.id
      where u.id = (p_data->>'user_id')::uuid and provider_session.id = (p_data->>'provider_session_id')::uuid
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now())
      and (provider_session.not_after is null or provider_session.not_after > now())) then
      raise exception 'Conta sem acesso administrativo.' using errcode = '42501';
    end if;
    delete from sella.web_sessions where expires_at < now();
    insert into sella.web_sessions (token_hash, user_id, provider_session_id, csrf, expires_at)
      values (p_data->>'hash', (p_data->>'user_id')::uuid, (p_data->>'provider_session_id')::uuid,
        p_data->>'csrf', now() + interval '12 hours');
  elsif p_action = 'delete' then
    delete from sella.web_sessions where token_hash = p_data->>'hash'; return '{}'::jsonb;
  elsif p_action <> 'get' then
    raise exception 'Operação inválida.' using errcode = '22023';
  end if;
  select w.* into s from sella.web_sessions w join sella.administrator a on a.auth_user_id = w.user_id
    join auth.users u on u.id = w.user_id join auth.sessions ps on ps.id = w.provider_session_id and ps.user_id = w.user_id
    where w.token_hash = p_data->>'hash' and w.expires_at > now()
    and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now())
    and (ps.not_after is null or ps.not_after > now());
  if not found then return 'null'::jsonb; end if;
  select jsonb_build_object('id', s.user_id, 'email', u.email, 'csrf', s.csrf) into answer from auth.users u where u.id = s.user_id;
  return answer;
end;
$$;
revoke all on function public.sella_session(text,jsonb) from public, anon, authenticated;
grant execute on function public.sella_session(text,jsonb) to service_role;

create function sella.payment_json(p_id uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('paid', p.paid, 'method', p.method, 'confirmedAt', p.confirmed_at, 'version', p.version)
    || case when r.id is null then '{}'::jsonb else jsonb_build_object('receipt',
      jsonb_build_object('id',r.id,'name',r.original_name,'type',r.mime_type,'size',r.size_bytes)) end
  from sella.payments p left join sella.receipts r on r.payment_id=p.id and r.retired_at is null where p.id=p_id;
$$;
revoke all on function sella.payment_json(uuid) from public, anon, authenticated;
grant execute on function sella.payment_json(uuid) to service_role;

create function public.sella_api(p_action text, p_actor uuid, p_data jsonb default '{}'::jsonb,
  p_request uuid default null, p_fingerprint text default '')
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb; prior sella.requests; payment sella.payments; receipt jsonb;
  v_member_id bigint; affected integer; expected integer;
begin
  if p_actor is null or not exists (select 1 from sella.administrator where auth_user_id=p_actor) then
    raise exception 'Conta sem acesso administrativo.' using errcode='42501';
  end if;
  perform set_config('sella.actor_id', p_actor::text, true);
  if p_request is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
    select * into prior from sella.requests where id=p_request;
    if found then
      if prior.actor_id<>p_actor or prior.fingerprint<>p_fingerprint or (p_action<>'request_get' and prior.action<>p_action) then
        raise exception 'A chave da operação já foi utilizada com outros dados.' using errcode='40001';
      end if;
      return prior.result;
    end if;
  end if;
  if p_action='request_get' then return 'null'::jsonb;
  elsif p_action='state' then
    select jsonb_build_object(
      'members', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'tel',m.phone,'email',m.email,
        'paymentDay',m.payment_day::text,'subscription',m.subscription,'version',m.version) order by m.name,m.id) from sella.members m),'[]'::jsonb),
      'tasks', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'text',t.text,'done',t.done,'version',t.version) order by t.created_at,t.id) from sella.tasks t),'[]'::jsonb),
      'classes', coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'start',c.starts_at,'end',c.ends_at,'notes',c.notes,'version',c.version) order by c.starts_at,c.id) from sella.classes c),'[]'::jsonb),
      'payments', coalesce((select jsonb_object_agg(month,items) from (select to_char(reference_month,'YYYY-MM') as month,
        jsonb_object_agg(member_id::text,sella.payment_json(id)) as items from sella.payments group by reference_month) p),'{}'::jsonb)
    ) into result;
  elsif p_action='member_create' then
    insert into sella.members (name,phone,email,birth_date,cpf,postal_code,street,house_number,district,city,registered_on,subscription,payment_day)
    values (p_data->>'name',p_data->>'tel',p_data->>'email',(p_data->>'birth')::date,p_data->>'cpf',p_data->>'cep',p_data->>'street',
      p_data->>'housenum',p_data->>'district',p_data->>'city',(p_data->>'registerDate')::date,p_data->>'subscription',(p_data->>'paymentDate')::smallint)
    returning id into v_member_id;
    result:=jsonb_build_object('id',v_member_id);
  elsif p_action='task_create' then
    insert into sella.tasks(text) values(p_data->>'text') returning id into v_member_id;
    select to_jsonb(t) into result from sella.tasks t where id=v_member_id;
  elsif p_action='task_update' then
    update sella.tasks set done=(p_data->>'done')::boolean where id=(p_data->>'id')::bigint and version=(p_data->>'version')::integer;
    get diagnostics affected=row_count;
    if affected<>1 then raise exception 'A tarefa foi alterada em outro acesso. Atualize os dados.' using errcode='40001'; end if;
    select to_jsonb(t) into result from sella.tasks t where id=(p_data->>'id')::bigint;
  elsif p_action='task_delete' then
    delete from sella.tasks where id=(p_data->>'id')::bigint and version=(p_data->>'version')::integer;
    get diagnostics affected=row_count;
    if affected<>1 then raise exception 'A tarefa foi alterada em outro acesso. Atualize os dados.' using errcode='40001'; end if;
    result:='{}'::jsonb;
  elsif p_action='class_save' then
    if (p_data->>'version')::integer=0 then
      insert into sella.classes(id,title,starts_at,ends_at,notes) values ((p_data->>'id')::uuid,p_data->>'title',
        (p_data->>'start')::timestamptz,(p_data->>'end')::timestamptz,p_data->>'notes');
    else
      update sella.classes set title=p_data->>'title',starts_at=(p_data->>'start')::timestamptz,
        ends_at=(p_data->>'end')::timestamptz,notes=p_data->>'notes'
        where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer;
      get diagnostics affected=row_count;
      if affected<>1 then raise exception 'A aula foi alterada em outro acesso. Atualize os dados.' using errcode='40001'; end if;
    end if;
    select jsonb_build_object('id',id,'title',title,'start',starts_at,'end',ends_at,'notes',notes,'version',version) into result
      from sella.classes where id=(p_data->>'id')::uuid;
  elsif p_action='class_delete' then
    delete from sella.classes where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer;
    get diagnostics affected=row_count;
    if affected<>1 then raise exception 'A aula foi alterada em outro acesso. Atualize os dados.' using errcode='40001'; end if;
    result:='{}'::jsonb;
  elsif p_action in ('payment_confirm','payment_undo') then
    perform pg_advisory_xact_lock(hashtextextended((p_data->>'memberId')||':'||(p_data->>'month'),1));
    select * into payment from sella.payments where member_id=(p_data->>'memberId')::bigint
      and reference_month=((p_data->>'month')||'-01')::date for update;
    expected:=coalesce((p_data->>'version')::integer,0);
    if coalesce(payment.version,0)<>expected then
      raise exception 'O pagamento foi alterado em outro acesso. Atualize os dados.' using errcode='40001';
    end if;
    if p_action='payment_undo' then
      if payment.id is null then raise exception 'Pagamento não encontrado.' using errcode='P0002'; end if;
      update sella.payments set paid=false where id=payment.id;
    else
      if payment.id is null then
        insert into sella.payments(member_id,reference_month,method) values ((p_data->>'memberId')::bigint,
          ((p_data->>'month')||'-01')::date,p_data->>'method') returning * into payment;
      else
        update sella.payments set paid=true,method=p_data->>'method',
          confirmed_at=case when paid then confirmed_at else now() end where id=payment.id;
      end if;
      receipt:=p_data->'receipt';
      if receipt is not null and receipt<>'null'::jsonb or not coalesce((p_data->>'keepReceipt')::boolean,false) or p_data->>'method'<>'pix' then
        update sella.receipts set retired_at=now() where payment_id=payment.id and retired_at is null;
      end if;
      if receipt is not null and receipt<>'null'::jsonb then
        insert into sella.receipts(id,payment_id,storage_key,original_name,mime_type,size_bytes,sha256)
          values ((receipt->>'id')::uuid,payment.id,receipt->>'key',receipt->>'name',receipt->>'type',(receipt->>'size')::integer,receipt->>'sha256');
      end if;
    end if;
    result:=sella.payment_json(payment.id);
  elsif p_action='receipt_get' then
    select jsonb_build_object('key',storage_key,'name',original_name,'type',mime_type,'size',size_bytes) into result
      from sella.receipts where id=(p_data->>'id')::uuid;
    if result is null then raise exception 'Comprovante não encontrado.' using errcode='P0002'; end if;
  else raise exception 'Operação inválida.' using errcode='22023';
  end if;
  if p_request is not null then
    insert into sella.requests(id,actor_id,action,fingerprint,result) values(p_request,p_actor,p_action,p_fingerprint,result);
  end if;
  return result;
end;
$$;
revoke all on function public.sella_api(text,uuid,jsonb,uuid,text) from public, anon, authenticated;
grant execute on function public.sella_api(text,uuid,jsonb,uuid,text) to service_role;
