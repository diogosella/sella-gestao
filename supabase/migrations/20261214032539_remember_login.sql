-- Remembered sessions last at most 30 days; normal sessions retain the 12-hour server limit.
-- Existing sessions, account authorization, provider revocation and RPC grants are preserved.
create or replace function public.sella_session(p_action text, p_data jsonb default '{}'::jsonb)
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
    if p_data ? 'remember' and jsonb_typeof(p_data->'remember') <> 'boolean' then
      raise exception 'Opção de sessão inválida.' using errcode = '22023';
    end if;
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
        p_data->>'csrf', now() + case when coalesce((p_data->>'remember')::boolean, false) then interval '30 days' else interval '12 hours' end);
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
