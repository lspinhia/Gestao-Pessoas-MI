-- Schema SQL para Supabase (PostgreSQL + Auth + RLS + Realtime)
-- Execute este script no SQL Editor do seu projeto Supabase ou via migração.

create extension if not exists pgcrypto;

-- Schema privado (não exposto na Data API) para funções auxiliares de RLS
create schema if not exists private;

-- 1. Tabelas principais
create table if not exists public.members (
  id text primary key default gen_random_uuid()::text,
  user_id uuid unique references auth.users(id) on delete set null,
  title text not null default '',
  name text not null,
  email text unique,
  sector text not null check (sector in ('1-D', '2-A', '2-C', 'UCIMI', 'Coordenação')),
  category text not null check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Aluno', 'Outro')),
  specialty text not null default 'Medicina Interna',
  mecanografico text not null default '',
  om_number text not null default '',
  medical_school text not null default '',
  student_number text not null default '',
  curricular_year text not null default '',
  role text not null default 'membro' check (role in ('coordenador', 'gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso')),
  vacation_quota numeric(4,1) not null default 22,
  stay_start_date date,
  stay_end_date date check (stay_end_date is null or stay_start_date is null or stay_end_date >= stay_start_date),
  intern_year text not null default '',
  intern_start_date date,
  tutor_id text references public.members(id) on delete set null,
  origin_service text not null default '',
  training_notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Migração idempotente para bases de dados já criadas anteriormente
alter table public.members add column if not exists title text not null default '';
alter table public.members alter column title set default '';
alter table public.members add column if not exists specialty text not null default 'Medicina Interna';
alter table public.members add column if not exists stay_start_date date;
alter table public.members add column if not exists stay_end_date date;
alter table public.members add column if not exists intern_year text not null default '';
alter table public.members add column if not exists intern_start_date date;
alter table public.members add column if not exists tutor_id text references public.members(id) on delete set null;
alter table public.members add column if not exists origin_service text not null default '';
alter table public.members add column if not exists training_notes text not null default '';
alter table public.members add column if not exists mecanografico text not null default '';
alter table public.members add column if not exists om_number text not null default '';
alter table public.members add column if not exists medical_school text not null default '';
alter table public.members add column if not exists student_number text not null default '';
alter table public.members add column if not exists curricular_year text not null default '';

do $$
declare
  v_con text;
begin
  select c.conname into v_con
  from pg_constraint c
  where c.conrelid = 'public.members'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%Especialista%'
    and pg_get_constraintdef(c.oid) ilike '%Outro%';
  if v_con is not null then
    execute format('alter table public.members drop constraint %I', v_con);
  end if;
  alter table public.members
    add constraint members_category_check
    check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Aluno', 'Outro'));
exception when duplicate_object then
  null;
end
$$;

do $$
declare
  v_con text;
begin
  select c.conname into v_con
  from pg_constraint c
  where c.conrelid = 'public.members'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%coordenador%'
    and pg_get_constraintdef(c.oid) ilike '%gestor_sector%';
  if v_con is not null then
    execute format('alter table public.members drop constraint %I', v_con);
  end if;
  alter table public.members
    add constraint members_role_check
    check (role in ('coordenador', 'gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso'));
exception when duplicate_object then
  null;
end
$$;

create table if not exists public.absences (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  period text not null default 'full' check (period in ('full', 'morning', 'afternoon')),
  reason text not null check (reason in ('Férias', 'Folgas', 'Baixa/Atestado', 'Descanso compensatório', 'Estágio', 'Licença', 'Outro')),
  status text not null default 'pendente' check (status in ('aprovada', 'pendente', 'rejeitada')),
  notes text default '',
  decision_note text default '',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.coverage_rules (
  id text primary key default gen_random_uuid()::text,
  sector text not null check (sector in ('1-D', '2-A', '2-C', 'UCIMI', 'Coordenação')),
  category text not null check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Outro', 'TOTAL')),
  min_present integer not null default 0 check (min_present >= 0),
  unique (sector, category)
);

delete from public.coverage_rules where category = 'Aluno';

do $$
declare
  v_con text;
begin
  select c.conname into v_con
  from pg_constraint c
  where c.conrelid = 'public.coverage_rules'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%Especialista%'
    and pg_get_constraintdef(c.oid) ilike '%TOTAL%';
  if v_con is not null then
    execute format('alter table public.coverage_rules drop constraint %I', v_con);
  end if;
  alter table public.coverage_rules
    add constraint coverage_rules_category_check
    check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Outro', 'TOTAL'));
exception when duplicate_object then
  null;
end
$$;

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  custom_holidays jsonb not null default '[]'::jsonb,
  alert_only_working_days boolean not null default true
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.intern_rotations (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  title text not null,
  location text not null default '',
  rotation_type text not null default 'externo' check (rotation_type in ('externo', 'interno')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  absence_id text references public.absences(id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.intern_evaluations (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  evaluation_type text not null check (evaluation_type in ('anual', 'estagio_externo', 'estagio')),
  residency_year text not null default '',
  rotation_id text references public.intern_rotations(id) on delete set null,
  subject text not null default '',
  evaluation_date date not null,
  jury_member_1 text not null default '',
  jury_member_2 text not null default '',
  jury_member_3 text not null default '',
  score numeric(4,1) check (score is null or (score >= 1.0 and score <= 20.0)),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.student_evaluations (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  subject text not null default '',
  evaluation_date date not null,
  jury_member_1 text not null default '',
  jury_member_2 text not null default '',
  jury_member_3 text not null default '',
  score numeric(4,1) check (score is null or (score >= 0.0 and score <= 20.0)),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  actor_id text references public.members(id) on delete set null,
  actor_name text not null default '',
  actor_role text not null default '',
  sector text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null default ''
);

create index if not exists idx_absences_dates on public.absences (start_date, end_date);
create index if not exists idx_absences_member on public.absences (member_id);
create index if not exists idx_members_sector on public.members (sector);
create index if not exists idx_members_tutor on public.members (tutor_id);
create index if not exists idx_members_email_lower on public.members (lower(email));
create index if not exists idx_intern_rotations_member on public.intern_rotations (member_id);
create index if not exists idx_intern_rotations_dates on public.intern_rotations (start_date, end_date);
create index if not exists idx_intern_rotations_absence on public.intern_rotations (absence_id);
create index if not exists idx_intern_evaluations_member on public.intern_evaluations (member_id);
create index if not exists idx_intern_evaluations_date on public.intern_evaluations (evaluation_date);
create index if not exists idx_intern_evaluations_rotation on public.intern_evaluations (rotation_id);
create index if not exists idx_student_evaluations_member on public.student_evaluations (member_id);
create index if not exists idx_student_evaluations_date on public.student_evaluations (evaluation_date);
create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_sector on public.audit_logs (sector);
create index if not exists idx_audit_logs_actor on public.audit_logs (actor_id);

-- 2. Funções auxiliares SECURITY DEFINER em schema privado (não expostas em /rest/v1/rpc)
create or replace function private.get_my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.members where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' limit 1;
$$;

create or replace function private.get_my_sector()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select sector from public.members where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' limit 1;
$$;

create or replace function private.get_my_member_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.members where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' limit 1;
$$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke execute on function private.get_my_role() from public, anon;
revoke execute on function private.get_my_sector() from public, anon;
revoke execute on function private.get_my_member_id() from public, anon;
grant execute on function private.get_my_role() to authenticated;
grant execute on function private.get_my_sector() to authenticated;
grant execute on function private.get_my_member_id() to authenticated;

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

-- Dados agregados anónimos para o perfil Membro Clássico (exclui coordenadores e não expõe nomes/emails/notas)
create or replace function public.get_anonymous_aggregates()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := private.get_my_role();
  v_my_id text := private.get_my_member_id();
  v_my_sector text := private.get_my_sector();
  v_members jsonb;
  v_absences jsonb;
begin
  if v_role <> 'membro' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb);
  end if;

  with anon_pool as (
    select
      m.id as real_id,
      'anon-' || row_number() over (order by m.id)::text as anon_id,
      m.sector,
      m.category,
      m.stay_start_date,
      m.stay_end_date,
      m.active
    from public.members m
    where m.active = true
      and m.role <> 'coordenador'
      and m.sector = v_my_sector
      and m.id <> coalesce(v_my_id, '')
  ),
  anon_abs as (
    select
      'anon-abs-' || row_number() over (order by a.id)::text as anon_abs_id,
      p2.anon_id,
      a.start_date,
      a.end_date,
      a.period,
      a.reason,
      a.status
    from public.absences a
    join anon_pool p2 on p2.real_id = a.member_id
    where a.status <> 'rejeitada'
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.anon_id,
            'sector', p.sector,
            'category', p.category,
            'stayStartDate', p.stay_start_date,
            'stayEndDate', p.stay_end_date,
            'active', p.active,
            'isAnonymous', true
          )
        )
        from anon_pool p
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', ab.anon_abs_id,
            'memberId', ab.anon_id,
            'startDate', ab.start_date,
            'endDate', ab.end_date,
            'period', ab.period,
            'reason', ab.reason,
            'status', ab.status,
            'isAnonymous', true
          )
        )
        from anon_abs ab
      ),
      '[]'::jsonb
    )
  into v_members, v_absences;

  return jsonb_build_object(
    'members', coalesce(v_members, '[]'::jsonb),
    'absences', coalesce(v_absences, '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.get_anonymous_aggregates() from public, anon;
grant execute on function public.get_anonymous_aggregates() to authenticated;

-- 3. Permissões da Data API e Row Level Security (RLS)
revoke all on public.members, public.absences, public.coverage_rules, public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations, public.audit_logs from anon;
grant select, insert, update, delete on public.members, public.absences, public.coverage_rules, public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations to authenticated;
grant select, insert on public.audit_logs to authenticated;

alter table public.members enable row level security;
alter table public.absences enable row level security;
alter table public.coverage_rules enable row level security;
alter table public.app_settings enable row level security;
alter table public.intern_rotations enable row level security;
alter table public.intern_evaluations enable row level security;
alter table public.student_evaluations enable row level security;
alter table public.audit_logs enable row level security;

-- Políticas MEMBERS
-- Apenas Coordenadores têm acesso a todos os sectores e aos dados dos coordenadores.
-- Todos os restantes perfis apenas visualizam elementos não-coordenadores do seu próprio sector.
-- Membro Clássico visualiza apenas o seu próprio registo individual (agregados anónimos do seu sector via RPC).
drop policy if exists members_select on public.members;
drop policy if exists members_all_coord on public.members;
drop policy if exists members_insert_coord on public.members;
drop policy if exists members_update_coord on public.members;
drop policy if exists members_delete_coord on public.members;

create policy members_select on public.members
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      role <> 'coordenador'
      and sector = (select private.get_my_sector())
      and (
        (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
        or (
          (select private.get_my_role()) = 'membro'
          and id = (select private.get_my_member_id())
        )
      )
    )
  );

create policy members_insert_coord on public.members
  for insert to authenticated
  with check ((select private.get_my_role()) = 'coordenador');

create policy members_update_coord on public.members
  for update to authenticated
  using ((select private.get_my_role()) = 'coordenador')
  with check ((select private.get_my_role()) = 'coordenador');

create policy members_delete_coord on public.members
  for delete to authenticated
  using ((select private.get_my_role()) = 'coordenador');

-- Políticas ABSENCES
drop policy if exists absences_select on public.absences;
drop policy if exists absences_insert on public.absences;
drop policy if exists absences_update on public.absences;
drop policy if exists absences_delete on public.absences;

create policy absences_select on public.absences
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or exists (
      select 1 from public.members m
      where m.id = member_id
        and m.role <> 'coordenador'
        and m.sector = (select private.get_my_sector())
        and (
          (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
          or (
            (select private.get_my_role()) = 'membro'
            and m.id = (select private.get_my_member_id())
          )
        )
    )
  );

create policy absences_insert on public.absences
  for insert to authenticated
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
    or (
      (select private.get_my_role()) in ('membro', 'membro_plus')
      and member_id = (select private.get_my_member_id())
      and status = 'pendente'
    )
  );

create policy absences_update on public.absences
  for update to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
    or (
      (select private.get_my_role()) in ('membro', 'membro_plus')
      and member_id = (select private.get_my_member_id())
      and status = 'pendente'
    )
  )
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
    or (
      (select private.get_my_role()) in ('membro', 'membro_plus')
      and member_id = (select private.get_my_member_id())
      and status = 'pendente'
    )
  );

create policy absences_delete on public.absences
  for delete to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
    or (
      (select private.get_my_role()) in ('membro', 'membro_plus')
      and member_id = (select private.get_my_member_id())
      and status = 'pendente'
    )
  );

-- Políticas COVERAGE_RULES
drop policy if exists rules_select on public.coverage_rules;
drop policy if exists rules_coord on public.coverage_rules;
drop policy if exists rules_insert_coord on public.coverage_rules;
drop policy if exists rules_update_coord on public.coverage_rules;
drop policy if exists rules_delete_coord on public.coverage_rules;

create policy rules_select on public.coverage_rules
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) is not null
      and sector = (select private.get_my_sector())
    )
  );

create policy rules_insert_coord on public.coverage_rules
  for insert to authenticated
  with check ((select private.get_my_role()) = 'coordenador');

create policy rules_update_coord on public.coverage_rules
  for update to authenticated
  using ((select private.get_my_role()) = 'coordenador')
  with check ((select private.get_my_role()) = 'coordenador');

create policy rules_delete_coord on public.coverage_rules
  for delete to authenticated
  using ((select private.get_my_role()) = 'coordenador');

-- Políticas APP_SETTINGS
drop policy if exists settings_select on public.app_settings;
drop policy if exists settings_coord on public.app_settings;
drop policy if exists settings_insert_coord on public.app_settings;
drop policy if exists settings_update_coord on public.app_settings;
drop policy if exists settings_delete_coord on public.app_settings;

create policy settings_select on public.app_settings
  for select to authenticated
  using ((select private.get_my_role()) is not null);

create policy settings_insert_coord on public.app_settings
  for insert to authenticated
  with check ((select private.get_my_role()) = 'coordenador');

create policy settings_update_coord on public.app_settings
  for update to authenticated
  using ((select private.get_my_role()) = 'coordenador')
  with check ((select private.get_my_role()) = 'coordenador');

create policy settings_delete_coord on public.app_settings
  for delete to authenticated
  using ((select private.get_my_role()) = 'coordenador');

-- Políticas INTERN_ROTATIONS
drop policy if exists intern_rotations_select on public.intern_rotations;
drop policy if exists intern_rotations_insert on public.intern_rotations;
drop policy if exists intern_rotations_update on public.intern_rotations;
drop policy if exists intern_rotations_delete on public.intern_rotations;

create policy intern_rotations_select on public.intern_rotations
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or exists (
      select 1 from public.members m
      where m.id = member_id
        and m.role <> 'coordenador'
        and m.sector = (select private.get_my_sector())
        and (
          (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
          or (
            (select private.get_my_role()) = 'membro'
            and m.id = (select private.get_my_member_id())
          )
        )
    )
  );

create policy intern_rotations_insert on public.intern_rotations
  for insert to authenticated
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy intern_rotations_update on public.intern_rotations
  for update to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  )
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy intern_rotations_delete on public.intern_rotations
  for delete to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

-- Políticas INTERN_EVALUATIONS
drop policy if exists intern_evaluations_select on public.intern_evaluations;
drop policy if exists intern_evaluations_insert on public.intern_evaluations;
drop policy if exists intern_evaluations_update on public.intern_evaluations;
drop policy if exists intern_evaluations_delete on public.intern_evaluations;

create policy intern_evaluations_select on public.intern_evaluations
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or exists (
      select 1 from public.members m
      where m.id = member_id
        and m.role <> 'coordenador'
        and m.sector = (select private.get_my_sector())
        and (
          (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
          or (
            (select private.get_my_role()) = 'membro'
            and m.id = (select private.get_my_member_id())
          )
        )
    )
  );

create policy intern_evaluations_insert on public.intern_evaluations
  for insert to authenticated
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy intern_evaluations_update on public.intern_evaluations
  for update to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  )
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy intern_evaluations_delete on public.intern_evaluations
  for delete to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

-- Políticas STUDENT_EVALUATIONS
drop policy if exists student_evaluations_select on public.student_evaluations;
drop policy if exists student_evaluations_insert on public.student_evaluations;
drop policy if exists student_evaluations_update on public.student_evaluations;
drop policy if exists student_evaluations_delete on public.student_evaluations;

create policy student_evaluations_select on public.student_evaluations
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or exists (
      select 1 from public.members m
      where m.id = member_id
        and m.role <> 'coordenador'
        and m.sector = (select private.get_my_sector())
        and (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
    )
  );

create policy student_evaluations_insert on public.student_evaluations
  for insert to authenticated
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy student_evaluations_update on public.student_evaluations
  for update to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  )
  with check (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

create policy student_evaluations_delete on public.student_evaluations
  for delete to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and exists (
        select 1 from public.members m
        where m.id = member_id
          and m.role <> 'coordenador'
          and m.sector = (select private.get_my_sector())
      )
    )
  );

-- Políticas AUDIT_LOGS
drop policy if exists audit_logs_select on public.audit_logs;
drop policy if exists audit_logs_insert on public.audit_logs;

create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and actor_role <> 'coordenador'
      and sector = (select private.get_my_sector())
    )
  );

create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (
    actor_id is null
    or actor_id = (select private.get_my_member_id())
  );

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

-- 4. Realtime (idempotente)
do $$
declare
  t text;
begin
  foreach t in array array['members', 'absences', 'coverage_rules', 'app_settings', 'intern_rotations', 'intern_evaluations', 'student_evaluations', 'audit_logs'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
