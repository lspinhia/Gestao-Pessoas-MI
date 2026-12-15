-- Migração v1.6.0 — executar uma vez no SQL Editor do Supabase (idempotente).
-- Equivale às secções correspondentes de supabase/schema.sql.

-- Associa automaticamente o utilizador autenticado ao registo de membro pelo email.
-- Apenas numa instalação nova (tabela members totalmente vazia) o primeiro utilizador autenticado é criado como Coordenador.
-- (v1.6.0) Deixou de haver promoção automática quando já existem membros, mesmo sem Coordenador vinculado.
create or replace function public.claim_member_profile()
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_member public.members;
  v_has_members boolean;
begin
  if v_uid is null then
    raise exception 'Utilizador não autenticado';
  end if;

  select * into v_member from public.members where user_id = v_uid limit 1;
  if found then
    if v_member.role = 'sem_acesso' then
      return null;
    end if;
    return v_member;
  end if;

  if v_email <> '' then
    update public.members
       set user_id = v_uid
     where lower(email) = v_email
       and user_id is null
       and role <> 'sem_acesso'
     returning * into v_member;
    if found then
      return v_member;
    end if;
  end if;

  select exists(select 1 from public.members)
    into v_has_members;

  if not v_has_members then
    insert into public.members (name, email, sector, category, role, user_id)
    values (coalesce(nullif(split_part(v_email, '@', 1), ''), 'Coordenador'), nullif(v_email, ''), 'Coordenação', 'Especialista', 'coordenador', v_uid)
    returning * into v_member;
    return v_member;
  end if;

  return null;
end;
$$;

revoke execute on function public.claim_member_profile() from public, anon;
grant execute on function public.claim_member_profile() to authenticated;

-- 3b. Segurança adicional (v1.6.0)

-- (a) Registo de contas apenas para emails previamente registados pelo Coordenador na aba Equipa.
--     Numa instalação nova (sem qualquer membro) o primeiro registo é permitido, para criar o Coordenador.
create or replace function private.enforce_registered_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.members) then
    return new;
  end if;
  if new.email is not null
     and exists (
       select 1 from public.members m
       where lower(m.email) = lower(new.email)
         and m.active = true
         and m.role <> 'sem_acesso'
     ) then
    return new;
  end if;
  raise exception 'EMAIL_NAO_REGISTADO: o email % não está registado na equipa.', coalesce(new.email, '(vazio)')
    using errcode = 'P0001';
end;
$$;

revoke execute on function private.enforce_registered_signup() from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.enforce_registered_signup() to supabase_auth_admin;

drop trigger if exists enforce_registered_signup on auth.users;
create trigger enforce_registered_signup
  before insert on auth.users
  for each row execute function private.enforce_registered_signup();

-- (b) Autoria do registo de auditoria preenchida pela base de dados (não pelo navegador),
--     impedindo registos com nome, perfil ou data falsificados.
create or replace function private.stamp_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.members;
  v_title text;
  v_name text;
begin
  select * into v_m
  from public.members
  where user_id = auth.uid() and active = true and role <> 'sem_acesso'
  limit 1;
  if not found then
    raise exception 'Sem permissão para registar entradas de auditoria.' using errcode = '42501';
  end if;
  v_title := trim(coalesce(v_m.title, ''));
  v_name := trim(coalesce(v_m.name, ''));
  new.actor_id := v_m.id;
  new.actor_name := case
    when v_title = '' or v_title = 'Outro(a)' or position(v_title || ' ' in v_name) = 1 then v_name
    else v_title || ' ' || v_name
  end;
  new.actor_role := v_m.role;
  if v_m.role <> 'coordenador' then
    new.sector := v_m.sector;
  end if;
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function private.stamp_audit_log() from public, anon;

drop trigger if exists stamp_audit_log on public.audit_logs;
create trigger stamp_audit_log
  before insert on public.audit_logs
  for each row execute function private.stamp_audit_log();
