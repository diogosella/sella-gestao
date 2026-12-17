-- Extend the existing server-only command API with a version-checked member update.
create or replace function public.sella_api(p_action text, p_actor uuid, p_data jsonb default '{}'::jsonb,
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
  elsif p_action='member_update' then
    update sella.members as m
      set phone=p_data->>'tel', subscription=p_data->>'subscription', payment_day=(p_data->>'paymentDate')::smallint
      where m.id=(p_data->>'id')::bigint and m.version=(p_data->>'version')::integer
      returning jsonb_build_object('id',m.id,'name',m.name,'tel',m.phone,'email',m.email,
        'paymentDay',m.payment_day::text,'subscription',m.subscription,'version',m.version) into result;
    if not found then
      raise exception 'A ficha foi alterada em outro acesso. Feche a edição e abra a ficha atualizada.' using errcode='40001';
    end if;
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
