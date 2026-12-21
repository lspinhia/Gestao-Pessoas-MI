-- Gestão de Pessoas MI — migração 2.18.0 (correr UMA vez no SQL Editor do Supabase, depois das anteriores).
-- 1. Só liga a conta à ficha com o e-mail confirmado.
-- 2. Definições: fim de sessão por inatividade e notificações por e-mail.
-- 3. Limpeza do registo de auditoria com mais de 2 anos (só Administradores).
-- Pode ser executada mais do que uma vez sem problemas.

-- v2.18.0: novas definições do Serviço.
alter table public.app_settings add column if not exists idle_logout_minutes integer not null default 30
  check (idle_logout_minutes between 0 and 480);
alter table public.app_settings add column if not exists email_notifications boolean not null default false;

create or replace function public.claim_member_profile()
returns public.members language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_member public.members;
begin
  if v_uid is null then
    raise exception 'Utilizador não autenticado';
  end if;
  select * into v_member from public.members where user_id = v_uid limit 1;
  if found then
    if v_member.role = 'sem_acesso' then return null; end if;
    if v_member.invited_at is not null then
      update public.members set invited_at = null where id = v_member.id returning * into v_member;
    end if;
    return v_member;
  end if;
  -- v2.18.0: só se liga a conta a uma ficha (ou se cria o primeiro Administrador) com o e-mail confirmado.
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    return null;
  end if;
  if v_email <> '' then
    update public.members set user_id = v_uid, invited_at = null
     where lower(email) = v_email and user_id is null and role <> 'sem_acesso'
     returning * into v_member;
    if found then return v_member; end if;
  end if;
  if not exists (select 1 from public.members) then
    insert into public.members (name, email, sector, category, role, user_id)
    values (coalesce(nullif(split_part(v_email, '@', 1), ''), 'Administrador'), nullif(v_email, ''), 'Direção', 'Especialista', 'administrador', v_uid)
    returning * into v_member;
    return v_member;
  end if;
  return null;
end;
$$;
revoke execute on function public.claim_member_profile() from public, anon;
grant execute on function public.claim_member_profile() to authenticated;

-- v2.18.0: limpeza do registo de auditoria (só Administradores). Apaga os registos com mais de p_months meses
-- (mínimo 12) e devolve quantos apagou. A acção fica ela própria registada.
create or replace function public.purge_audit_logs(p_months integer default 24)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_months integer := greatest(coalesce(p_months, 24), 12);
begin
  if (select private.get_my_role()) is distinct from 'administrador' then
    raise exception 'Apenas os Administradores podem limpar o registo de auditoria.';
  end if;
  delete from public.audit_logs where created_at < now() - make_interval(months => v_months);
  get diagnostics v_n = row_count;
  insert into public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, summary)
  select m.id, m.name, m.role, 'delete', 'audit_logs',
         format('Limpeza do registo de auditoria: %s registos com mais de %s meses apagados', v_n, v_months)
    from public.members m where m.user_id = auth.uid() limit 1;
  return v_n;
end;
$$;
revoke execute on function public.purge_audit_logs(integer) from public, anon;
grant execute on function public.purge_audit_logs(integer) to authenticated;

-- v2.18.0: notificações por e-mail dos pedidos de ausência. A função «notificar» (Edge Function) chama esta
-- função com a chave secreta; devolve os destinatários e os dados do pedido. Cada aviso só é enviado uma vez
-- (tabela absence_notifications), para que ninguém possa repetir envios.
create table if not exists public.absence_notifications (
  absence_id text not null,
  event text not null check (event in ('novo', 'decisao')),
  stamp timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (absence_id, event, stamp)
);
alter table public.absence_notifications enable row level security;
revoke all on public.absence_notifications from anon, authenticated;

create or replace function public.absence_notification_payload(p_absence text, p_event text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.absences;
  m public.members;
  v_area text;
  v_stamp timestamptz;
  v_to jsonb;
  v_n integer;
begin
  if not coalesce((select email_notifications from public.app_settings where id = 1), false) then
    return jsonb_build_object('skip', 'desligadas');
  end if;
  select * into a from public.absences where id = p_absence;
  if not found then return jsonb_build_object('skip', 'pedido inexistente'); end if;
  select * into m from public.members where id = a.member_id;
  v_area := private.sector_area(m.sector);
  if p_event = 'novo' then
    if a.status <> 'pendente' or a.created_at < now() - interval '15 minutes' then
      return jsonb_build_object('skip', 'pedido não é novo');
    end if;
    v_stamp := a.created_at;
    -- Quem pode aprovar: Administradores; Coordenadores da área da pessoa (se esta não for Administrador nem
    -- Coordenador); Gestores de Sector da enfermaria da pessoa (idem). Nunca a própria pessoa.
    select coalesce(jsonb_agg(distinct jsonb_build_object('email', lower(x.email), 'name', x.name)), '[]'::jsonb) into v_to
      from public.members x
     where x.active and x.user_id is not null and coalesce(x.email, '') <> '' and x.id <> m.id
       and (
         x.role = 'administrador'
         or (x.role = 'coordenador' and m.role not in ('administrador', 'coordenador') and exists (
               select 1 from (
                 select private.sector_area(x.sector) as ar where x.team_member
                 union all select substr(sc, 6) from unnest(x.access_scopes) sc where sc like 'area:%'
               ) t where t.ar is not null and private.member_in_area(m.id, t.ar, a.start_date, a.end_date)))
         or (x.role = 'gestor_sector' and m.role not in ('administrador', 'coordenador') and (
               (x.team_member and x.sector = m.sector)
               or ('sector:' || m.sector) = any(x.access_scopes)
               or ('area:' || coalesce(v_area, '')) = any(x.access_scopes)))
       );
  elsif p_event = 'decisao' then
    if a.status not in ('aprovada', 'rejeitada') or a.decided_at is null or a.decided_at < now() - interval '15 minutes' then
      return jsonb_build_object('skip', 'sem decisão recente');
    end if;
    v_stamp := a.decided_at;
    if m.user_id is null or coalesce(m.email, '') = '' then
      v_to := '[]'::jsonb;
    else
      v_to := jsonb_build_array(jsonb_build_object('email', lower(m.email), 'name', m.name));
    end if;
  else
    raise exception 'Evento desconhecido';
  end if;
  insert into public.absence_notifications (absence_id, event, stamp) values (a.id, p_event, v_stamp)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('skip', 'já enviado'); end if;
  return jsonb_build_object(
    'to', v_to,
    'member', m.name,
    'sector', m.sector,
    'reason', a.reason,
    'start', a.start_date,
    'end', a.end_date,
    'period', a.period,
    'status', a.status,
    'decisionNote', coalesce(a.decision_note, '')
  );
end;
$$;
revoke execute on function public.absence_notification_payload(text, text) from public, anon, authenticated;
grant execute on function public.absence_notification_payload(text, text) to service_role;
