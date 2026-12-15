-- =====================================================================
-- Gestão de Pessoas MI — actualização 2.7.0
-- 1. Registo da última cópia de segurança completa do Serviço (feita por um Administrador),
--    para a app avisar quando passarem mais de 7 dias.
-- 2. Auditoria: os Coordenadores passam a ver também as alterações feitas pelos
--    Administradores na sua área. As alterações gerais dos Administradores (definições,
--    áreas, feriados) deixam de ficar associadas à área de quem as fez.
-- Correr uma vez no SQL Editor do Supabase (depois das actualizações 2.3.1 e 2.4.0).
-- =====================================================================

alter table public.app_settings add column if not exists last_backup_at timestamptz;
alter table public.app_settings add column if not exists last_backup_by text not null default '';

create or replace function public.record_service_backup()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_now timestamptz := now();
begin
  if not (select private.is_admin()) then
    raise exception 'Apenas um Administrador regista cópias de segurança completas.' using errcode = '42501';
  end if;
  select trim(coalesce(name, '')) into v_name from public.members where user_id = auth.uid() and active = true limit 1;
  insert into public.app_settings (id) values (1) on conflict (id) do nothing;
  update public.app_settings set last_backup_at = v_now, last_backup_by = coalesce(v_name, '') where id = 1;
  return v_now;
end;
$$;
revoke execute on function public.record_service_backup() from public, anon;
grant execute on function public.record_service_backup() to authenticated;

create or replace function private.stamp_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_m public.members;
  v_title text;
  v_name text;
  v_area text;
begin
  select * into v_m from public.members
  where user_id = auth.uid() and active = true and role <> 'sem_acesso' limit 1;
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
  -- A enfermaria (e a área) do registo é a da pessoa afectada quando indicada; senão a de quem regista.
  -- Alterações gerais de um Administrador (sem enfermaria) ficam sem área: só os Administradores as vêem.
  if v_m.role not in ('administrador', 'coordenador') then
    new.sector := v_m.sector;
  elsif new.sector is null or new.sector = '' then
    new.sector := case when v_m.role = 'administrador' then '' else v_m.sector end;
  end if;
  select area_id into v_area from public.sectors where id = new.sector;
  new.area := coalesce(v_area, '');
  new.created_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_audit_log() from public, anon;

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.get_my_role()) = 'coordenador' and area <> '' and area = (select private.get_my_area()))
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and actor_role not in ('administrador', 'coordenador')
      and sector = (select private.get_my_sector())
    )
  );

select 'Actualização 2.7.0 aplicada' as resultado;
