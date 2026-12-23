-- =====================================================================
-- Gestão de Pessoas MI — esquema Supabase (PostgreSQL + Auth + RLS + Realtime)
-- Versão 2.0.0 · Serviço de Medicina Interna (áreas A–D)
-- Executar uma vez no SQL Editor de um projeto Supabase NOVO (é idempotente).
-- Este ficheiro é público: não contém nomes nem e-mails da equipa.
-- =====================================================================

create extension if not exists pgcrypto;
create schema if not exists private;

-- ---------------------------------------------------------------------
-- 1. Organização do Serviço: áreas e enfermarias (setores)
-- ---------------------------------------------------------------------
create table if not exists public.areas (
  id text primary key,                       -- 'A', 'B', 'C', 'D'
  name text not null,                        -- 'Área A'
  color text not null default '#0f766e',
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.sectors (
  id text primary key,                       -- 'Med. 3-B', 'UCIMI', 'Coord. A', 'Direção'
  area_id text references public.areas(id) on update cascade on delete restrict, -- null = Direção do Serviço
  label text not null,
  color text not null default '#0f766e',
  bg text not null default '#ccfbf1',
  is_coordination boolean not null default false,
  sort_order integer not null default 0,
  active boolean not null default true
);

insert into public.areas (id, name, color, sort_order) values
  ('A', 'Área A', '#2f7fd0', 1),
  ('B', 'Área B', '#78bee9', 2),
  ('C', 'Área C', '#17908c', 3),
  ('D', 'Área D', '#2cba85', 4)
on conflict (id) do nothing;

insert into public.sectors (id, area_id, label, color, bg, is_coordination, sort_order) values
  ('Direção',   null, 'Direção do Serviço', '#0f172a', '#e2e8f0', true, 0),
  ('Coord. A',  'A',  'Coordenação A', '#1d4ed8', '#dbeafe', true, 10),
  ('Med. 3-B',  'A',  'Med. 3-B',      '#2563eb', '#dbeafe', false, 11),
  ('Med. 3-C',  'A',  'Med. 3-C',      '#1e40af', '#e0e7ff', false, 12),
  ('Coord. B',  'B',  'Coordenação B', '#0369a1', '#e0f2fe', true, 20),
  ('Med. 1-A',  'B',  'Med. 1-A',      '#0284c7', '#e0f2fe', false, 21),
  ('Med. 1-B',  'B',  'Med. 1-B',      '#0891b2', '#cffafe', false, 22),
  ('Med. 1-C',  'B',  'Med. 1-C',      '#0e7490', '#cffafe', false, 23),
  ('Coord. C',  'C',  'Coordenação C', '#b45309', '#fef3c7', true, 30),
  ('Med. 1-D',  'C',  'Med. 1-D',      '#0284c7', '#e0f2fe', false, 31),
  ('Med. 2-A',  'C',  'Med. 2-A',      '#0f766e', '#ccfbf1', false, 32),
  ('Med. 2-C',  'C',  'Med. 2-C',      '#7c3aed', '#ede9fe', false, 33),
  ('UCIMI',     'C',  'UCIMI',         '#be123c', '#ffe4e6', false, 34),
  ('Coord. D',  'D',  'Coordenação D', '#047857', '#d1fae5', true, 40),
  ('Med. 2-B',  'D',  'Med. 2-B',      '#059669', '#d1fae5', false, 41),
  ('Med. 2-D',  'D',  'Med. 2-D',      '#15803d', '#dcfce7', false, 42),
  ('Med. 2-F',  'D',  'Med. 2-F',      '#4d7c0f', '#ecfccb', false, 43)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. Pessoas, colocações por período e restantes tabelas
-- ---------------------------------------------------------------------
create table if not exists public.members (
  id text primary key default gen_random_uuid()::text,
  user_id uuid unique references auth.users(id) on delete set null,
  title text not null default '',
  name text not null,
  email text unique,
  -- Enfermaria actual (mantida automaticamente a partir de member_assignments)
  sector text not null references public.sectors(id) on update cascade on delete restrict,
  category text not null check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Aluno', 'Outro')),
  specialty text not null default 'Medicina Interna',
  mecanografico text not null default '',
  om_number text not null default '',
  medical_school text not null default '',
  student_number text not null default '',
  curricular_year text not null default '',
  role text not null default 'membro' check (role in ('administrador', 'coordenador', 'gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso')),
  vacation_quota numeric(4,1) not null default 22,
  stay_start_date date,
  stay_end_date date check (stay_end_date is null or stay_start_date is null or stay_end_date >= stay_start_date),
  intern_year text not null default '',
  intern_start_date date,
  tutor_id text references public.members(id) on delete set null,
  origin_service text not null default '',
  training_notes text not null default '',
  active boolean not null default true,
  -- Convite por e-mail ainda por aceitar (v2.9.0)
  invited_at timestamptz,
  -- Utilizadores fora da equipa (ex.: Secretariado): têm conta e perfil, mas não entram nas listas,
  -- calendários, contagens, cobertura nem análises (v2.9.0)
  team_member boolean not null default true,
  job_title text not null default '',
  -- Âmbitos de acesso adicionais, definidos por um Administrador (v2.9.0):
  -- 'area:<id>' (uma área inteira), 'sector:<id>' (uma enfermaria) ou 'dir' (Direção e Coordenações).
  access_scopes text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Histórico de colocações: em que enfermaria (e portanto área) esteve cada pessoa, e quando.
create table if not exists public.member_assignments (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  sector_id text not null references public.sectors(id) on update cascade on delete restrict,
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.absences (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  period text not null default 'full' check (period in ('full', 'morning', 'afternoon')),
  reason text not null check (reason in ('Férias', 'Folgas', 'Baixa/Atestado', 'Descanso compensatório', 'Estágio', 'Licença', 'Comissão Gratuita - Formação', 'Outro')),
  status text not null default 'pendente' check (status in ('aprovada', 'pendente', 'rejeitada')),
  notes text default '',
  decision_note text default '',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.coverage_rules (
  id text primary key default gen_random_uuid()::text,
  sector text not null references public.sectors(id) on update cascade on delete cascade,
  category text not null check (category in ('Especialista', 'Interno Formação Específica', 'Interno Formação Geral', 'Outro', 'TOTAL')),
  min_present integer not null default 0 check (min_present >= 0),
  unique (sector, category)
);

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  custom_holidays jsonb not null default '[]'::jsonb,
  alert_only_working_days boolean not null default true,
  last_backup_at timestamptz,                -- última cópia de segurança completa (Administrador)
  last_backup_by text not null default '',
  idle_logout_minutes integer not null default 30 check (idle_logout_minutes between 0 and 480), -- 0 = nunca
  email_notifications boolean not null default false
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- v2.18.0: novas definições do Serviço.
alter table public.app_settings add column if not exists idle_logout_minutes integer not null default 30
  check (idle_logout_minutes between 0 and 480);
alter table public.app_settings add column if not exists email_notifications boolean not null default false;

-- v2.22.0: dias de férias de cada pessoa em cada ano. «days» e «carried» são os valores validados; «proposed_*» é o que
-- a própria pessoa preencheu e aguarda validação. Sem linha (ou sem «days»), valem os dias habituais da ficha.
create table if not exists public.vacation_entitlements (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  year integer not null check (year between 2020 and 2100),
  days numeric(5,1) check (days between 0 and 200),
  carried numeric(5,1) check (carried between 0 and 400),   -- dias de anos anteriores; vazio = calculados pela app
  proposed_days numeric(5,1) check (proposed_days between 0 and 200),
  proposed_carried numeric(5,1) check (proposed_carried between 0 and 400),
  proposed_note text not null default '',
  proposed_at timestamptz,
  decision_note text not null default '',
  decided_at timestamptz,
  revision integer default 1,
  created_at timestamptz not null default now(),
  unique (member_id, year)
);

-- v2.22.0: férias que passam para o ano seguinte.
alter table public.app_settings add column if not exists vacation_start_year integer not null default 2027
  check (vacation_start_year between 2020 and 2100);        -- primeiro ano cujos dias por gozar transitam
alter table public.app_settings add column if not exists vacation_carry_limit text
  check (vacation_carry_limit ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'); -- mês-dia até ao qual se gozam; vazio = sem limite

-- v2.22.0: pedido para cancelar ou alterar uma ausência já aprovada. A ausência mantém-se até haver decisão.
alter table public.absences add column if not exists change_type text check (change_type in ('cancelar', 'alterar'));
alter table public.absences add column if not exists change_start date;
alter table public.absences add column if not exists change_end date;
alter table public.absences add column if not exists change_period text check (change_period in ('full', 'morning', 'afternoon'));
alter table public.absences add column if not exists change_note text;
alter table public.absences add column if not exists change_at timestamptz;
alter table public.absences add column if not exists cancelled_at timestamptz; -- cancelada a pedido (estado «rejeitada»)

-- v2.23.0: resultado do último pedido sobre a ausência aprovada, para o mostrar (e enviar) a quem o fez.
alter table public.absences add column if not exists change_result text
  check (change_result in ('cancelar_aceite', 'cancelar_recusado', 'alterar_aceite', 'alterar_recusado'));

-- v2.23.0: escalas de urgência (piloto na Área C). A escala da Urgência Interna é importada do Excel; a da Urgência Externa
-- resulta da rotação fixa das equipas (duty_rotation) e das equipas de cada pessoa (duty_teams), mais os turnos extra.
-- As trocas ficam à parte (duty_swaps), pelo que se mantêm quando a escala do mês volta a ser importada.
create table if not exists public.duty_shifts (
  id text primary key default gen_random_uuid()::text,
  service text not null check (service in ('interna', 'externa')),   -- «externa»: só turnos extra
  shift_date date not null,
  shift text not null check (shift in ('dia', 'noite')),
  slot integer check (slot between 1 and 9),                          -- 1.º, 2.º e 3.º elemento (Urgência Interna)
  member_id text references public.members(id) on delete cascade,
  person_name text not null default '',                               -- nome tal como consta do Excel
  notes text not null default '',
  revision integer default 1,
  created_at timestamptz not null default now(),
  check (member_id is not null or person_name <> ''),
  check ((service = 'interna') = (slot is not null))
);
create unique index if not exists duty_shifts_extra_idx on public.duty_shifts (shift_date, shift, member_id) where service = 'externa';
create index if not exists duty_shifts_member_idx on public.duty_shifts (member_id);

create table if not exists public.duty_swaps (
  id text primary key default gen_random_uuid()::text,
  service text not null check (service in ('interna', 'externa')),
  shift_date date not null,
  shift text not null check (shift in ('dia', 'noite')),
  out_member_id text references public.members(id) on delete cascade,
  out_name text not null default '',                                  -- quem sai, se não tiver ficha na app
  in_member_id text references public.members(id) on delete set null, -- quem entra; vazio = pessoa de fora do Serviço
  in_name text not null default '',                                   -- nome de quem entra, se for de fora (opcional)
  notes text not null default '',
  revision integer default 1,
  created_at timestamptz not null default now(),
  check (out_member_id is not null or out_name <> ''),
  check (in_member_id is distinct from out_member_id or in_member_id is null)
);
create unique index if not exists duty_swaps_out_idx on public.duty_swaps (service, shift_date, shift, coalesce(out_member_id, out_name));

-- v2.27.0: a Urgência Interna tem três escalas (UI-1, UI-2 e UI-3). As anteriores a esta versão são da UI-2.
alter table public.duty_shifts add column if not exists unit text;
alter table public.duty_swaps add column if not exists unit text;
update public.duty_shifts set unit = 'UI-2' where service = 'interna' and unit is null;
update public.duty_swaps set unit = 'UI-2' where service = 'interna' and unit is null;
alter table public.duty_shifts drop constraint if exists duty_shifts_unit_check;
alter table public.duty_shifts add constraint duty_shifts_unit_check check (case when service = 'interna' then unit is not null and unit in ('UI-1', 'UI-2', 'UI-3') else unit is null end);
alter table public.duty_swaps drop constraint if exists duty_swaps_unit_check;
alter table public.duty_swaps add constraint duty_swaps_unit_check check (case when service = 'interna' then unit is not null and unit in ('UI-1', 'UI-2', 'UI-3') else unit is null end);
drop index if exists public.duty_shifts_slot_idx;
create unique index if not exists duty_shifts_unit_slot_idx on public.duty_shifts (shift_date, shift, unit, slot) where service = 'interna';

create table if not exists public.duty_teams (
  id text primary key default gen_random_uuid()::text,
  member_id text not null references public.members(id) on delete cascade,
  team integer not null check (team between 1 and 99),
  start_date date not null,
  end_date date,
  revision integer default 1,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index if not exists duty_teams_member_idx on public.duty_teams (member_id);

-- v2.28.0: escalas da Urgência Interna atualizadas a partir das folhas do Google.
-- «duty_links»: a ligação de cada UI e mês, com o que a folha dizia na última leitura («snapshot»: d, s, n, name, m).
-- Só o que muda entre duas leituras se aplica à escala: o que foi corrigido na app mantém-se.
create table if not exists public.duty_links (
  id text primary key default gen_random_uuid()::text,
  unit text not null check (unit in ('UI-1', 'UI-2', 'UI-3')),
  month date not null check (extract(day from month) = 1),
  url text not null check (url ~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]{20,}/export\?format=xlsx(&resourcekey=[A-Za-z0-9_%.-]+)?$'),
  snapshot jsonb not null default '[]'::jsonb,
  checked_at timestamptz,                                             -- última tentativa de leitura
  read_at timestamptz,                                                -- última leitura com êxito
  error text not null default '',                                     -- porque falhou a última tentativa
  created_at timestamptz not null default now(),
  unique (unit, month)
);
-- «duty_sheet_changes»: cada turno alterado por uma folha, para quem gere a escala saber o que mudou.
create table if not exists public.duty_sheet_changes (
  id text primary key default gen_random_uuid()::text,
  unit text not null,
  shift_date date not null,
  shift text not null,
  slot integer not null,
  out_member_id text references public.members(id) on delete set null,
  out_name text not null default '',
  in_member_id text references public.members(id) on delete set null,
  in_name text not null default '',
  overrode boolean not null default false,                            -- substituiu uma correção feita na app
  created_at timestamptz not null default now()
);
create index if not exists duty_sheet_changes_date_idx on public.duty_sheet_changes (shift_date);
-- Nome novo vindo de uma folha que não corresponde a nenhuma ficha: falta confirmar quem é.
alter table public.duty_shifts add column if not exists unconfirmed boolean not null default false;

-- Rotação fixa: «pairs» é a lista de [equipa de dia, equipa de noite], um par por dia a partir de start_date, em ciclo.
create table if not exists public.duty_rotation (
  id integer primary key default 1 check (id = 1),
  start_date date not null,
  pairs jsonb not null check (jsonb_typeof(pairs) = 'array' and jsonb_array_length(pairs) > 0)
);

alter table public.app_settings add column if not exists duty_areas text[] not null default '{C}'; -- áreas com escalas na app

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
  area text not null default '',
  sector text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null default ''
);

create index if not exists idx_sectors_area on public.sectors (area_id);
create index if not exists idx_assignments_member on public.member_assignments (member_id, start_date);
create index if not exists idx_assignments_sector on public.member_assignments (sector_id);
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
create index if not exists idx_audit_logs_area on public.audit_logs (area);
create index if not exists idx_audit_logs_sector on public.audit_logs (sector);
create index if not exists idx_audit_logs_actor on public.audit_logs (actor_id);

-- ---------------------------------------------------------------------
-- 3. Funções auxiliares (schema privado, não expostas na Data API)
-- ---------------------------------------------------------------------
-- Verificação em dois passos (v2.21.0): quem a activou só tem acesso depois de indicar o código. É a base de dados que
-- o exige, para que uma palavra-passe roubada não chegue, mesmo fora da app. Quem não a activou não nota diferença.
create or replace function private.session_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status::text = 'verified');
$$;
revoke execute on function private.session_ok() from public, anon, authenticated;

create or replace function private.get_my_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.members
  where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' and (select private.session_ok()) limit 1;
$$;

create or replace function private.get_my_member_id()
returns text language sql stable security definer set search_path = '' as $$
  select id from public.members
  where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' and (select private.session_ok()) limit 1;
$$;

create or replace function private.get_my_sector()
returns text language sql stable security definer set search_path = '' as $$
  select sector from public.members
  where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' and (select private.session_ok()) limit 1;
$$;

-- Área da pessoa autenticada (pela sua enfermaria actual; a Direção não tem área)
create or replace function private.get_my_area()
returns text language sql stable security definer set search_path = '' as $$
  select s.area_id from public.members m join public.sectors s on s.id = m.sector
  where m.user_id = (select auth.uid()) and m.active = true and m.role <> 'sem_acesso' and (select private.session_ok()) limit 1;
$$;

create or replace function private.sector_area(p_sector text)
returns text language sql stable security definer set search_path = '' as $$
  select area_id from public.sectors where id = p_sector;
$$;

-- Âmbitos de acesso da pessoa autenticada (v2.9.0). Um membro da equipa tem sempre a sua enfermaria (e área);
-- os âmbitos adicionais (access_scopes) acrescentam áreas, enfermarias ou a Direção. Um utilizador fora da
-- equipa tem apenas os âmbitos atribuídos.
create or replace function private.get_my_scopes()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce((select access_scopes from public.members
    where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' and (select private.session_ok()) limit 1), '{}'::text[]);
$$;

create or replace function private.i_am_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select team_member from public.members
    where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' and (select private.session_ok()) limit 1), false);
$$;

-- Áreas da pessoa autenticada (a da sua enfermaria, se for da equipa, mais as atribuídas)
create or replace function private.get_my_areas()
returns text[] language sql stable security definer set search_path = '' as $$
  select array(
    select distinct x from (
      select (select private.get_my_area()) as x where (select private.i_am_team())
      union all
      select substr(sc, 6) from unnest((select private.get_my_scopes())) sc where sc like 'area:%'
    ) t where x is not null
  );
$$;

create or replace function private.my_has_area(p_area text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_area is not null and p_area <> '' and p_area = any(private.get_my_areas());
$$;

-- A enfermaria está no âmbito da pessoa autenticada (a sua, uma atribuída, ou de uma área atribuída)?
create or replace function private.my_has_sector(p_sector text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_sector is not null and (
    ((select private.i_am_team()) and p_sector = (select private.get_my_sector()))
    or ('sector:' || p_sector) = any(private.get_my_scopes())
    or ('area:' || coalesce(private.sector_area(p_sector), '')) = any(private.get_my_scopes())
  );
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) = 'administrador', false);
$$;

-- A pessoa esteve colocada na área p_area em algum dia do intervalo [p_from, p_to]?
-- Sem histórico de colocações, usa a enfermaria actual.
create or replace function private.member_in_area(p_member text, p_area text, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_area is not null and (
    exists (
      select 1 from public.member_assignments ma
      join public.sectors s on s.id = ma.sector_id
      where ma.member_id = p_member
        and s.area_id = p_area
        and ma.start_date <= p_to
        and (ma.end_date is null or ma.end_date >= p_from)
    )
    or (
      not exists (select 1 from public.member_assignments ma2 where ma2.member_id = p_member)
      and exists (
        select 1 from public.members m join public.sectors s on s.id = m.sector
        where m.id = p_member and s.area_id = p_area
      )
    )
  );
$$;

-- A pessoa esteve, em algum dia de [p_from, p_to], numa das áreas da pessoa autenticada? (v2.9.0)
create or replace function private.member_in_my_areas(p_member text, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from unnest((select private.get_my_areas())) a where private.member_in_area(p_member, a, p_from, p_to));
$$;

-- O coordenador autenticado pode gerir esta pessoa nestas datas? (pessoa na sua área, sem perfil de gestão superior)
create or replace function private.coord_manages(p_member text, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.get_my_role()) = 'coordenador'
    and (
      p_member = (select private.get_my_member_id())
      or (
        private.member_in_my_areas(p_member, p_from, p_to)
        and not exists (select 1 from public.members m where m.id = p_member and m.role in ('administrador', 'coordenador'))
      )
    );
$$;

-- Pessoas visíveis ao coordenador (v2.13.0): toda a informação de todas as áreas, só para consulta.
-- O que o coordenador pode alterar continua limitado à sua área (private.coord_manages).
create or replace function private.coord_sees(p_member text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) = 'coordenador', false) and p_member is not null;
$$;

-- Mesmo setor (enfermaria) que a pessoa autenticada e sem perfil de coordenação/administração
create or replace function private.same_sector_member(p_member text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.id = p_member
      and m.role not in ('administrador', 'coordenador')
      and private.my_has_sector(m.sector)
  );
$$;

-- (v3.1.0) A pessoa esteve, em algum dia de [p_from, p_to], numa enfermaria do âmbito da pessoa autenticada?
create or replace function private.member_in_my_sectors(p_member text, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.member_assignments ma
       where ma.member_id = p_member and ma.start_date <= p_to and (ma.end_date is null or ma.end_date >= p_from)
         and private.my_has_sector(ma.sector_id))
    or (not exists (select 1 from public.member_assignments ma2 where ma2.member_id = p_member)
      and exists (select 1 from public.members m where m.id = p_member and private.my_has_sector(m.sector)));
$$;

-- (v2.14.0) O Gestor de Sector gere esta pessoa? (do seu sector, com perfil até Membro Plus, e não ele próprio)
create or replace function private.gestor_manages(p_member text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.get_my_role()) = 'gestor_sector'
    and p_member is distinct from (select private.get_my_member_id())
    and exists (
      select 1 from public.members m
      where m.id = p_member
        and m.role in ('membro_plus', 'membro', 'consulta', 'sem_acesso')
        and private.my_has_sector(m.sector)
    );
$$;

-- Escalas (v2.23.0): a pessoa autenticada pertence a uma área com escalas na app?
create or replace function private.in_duty_area()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_settings a, public.sectors s
     where a.id = 1 and s.area_id = any(a.duty_areas) and (private.my_has_sector(s.id) or private.my_has_area(s.area_id))
  );
$$;

-- Importa escalas e regista trocas e turnos extra: Administradores e Coordenadores das áreas com escalas.
create or replace function private.manages_duty()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin()) or ((select private.get_my_role()) = 'coordenador' and (select private.in_duty_area()));
$$;

-- Vê a escala completa: Administradores, Coordenadores e Gestores de Sector das áreas com escalas. Os outros vêem os seus turnos.
create or replace function private.sees_duty()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin()) or coalesce((select private.get_my_role()) = 'coordenador', false)
    or (coalesce((select private.get_my_role()) = 'gestor_sector', false) and (select private.in_duty_area()));
$$;

-- Direção e Coordenações (grupo «DIR»): enfermarias sem área (Direção) ou marcadas como Coordenação.
create or replace function private.is_dir_sector(p_sector text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.area_id is null or s.is_coordination from public.sectors s where s.id = p_sector), false);
$$;

-- A pessoa autenticada pertence à Direção ou a uma Coordenação (e tem um perfil que consulta a equipa)?
-- Estes membros vêem (só para consulta) as pessoas e ausências da Direção e de todas as Coordenações.
create or replace function private.i_am_dir()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) in ('coordenador', 'gestor_sector', 'consulta')
    and (
      ((select private.i_am_team()) and private.is_dir_sector((select private.get_my_sector())))
      or 'dir' = any(private.get_my_scopes())
    ), false);
$$;

-- A pessoa esteve colocada na Direção ou numa Coordenação em algum dia de [p_from, p_to]?
create or replace function private.member_in_dir(p_member text, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.member_assignments ma
      where ma.member_id = p_member and private.is_dir_sector(ma.sector_id)
        and ma.start_date <= p_to and (ma.end_date is null or ma.end_date >= p_from)
    )
    or (
      not exists (select 1 from public.member_assignments ma2 where ma2.member_id = p_member)
      and exists (select 1 from public.members m where m.id = p_member and private.is_dir_sector(m.sector))
    );
$$;

-- Última cópia de segurança completa do Serviço (v2.7.0)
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

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'private.get_my_role()', 'private.get_my_member_id()', 'private.get_my_sector()', 'private.get_my_area()',
    'private.is_admin()', 'private.sector_area(text)', 'private.member_in_area(text, text, date, date)',
    'private.coord_manages(text, date, date)', 'private.coord_sees(text)', 'private.same_sector_member(text)',
    'private.get_my_scopes()', 'private.i_am_team()', 'private.get_my_areas()', 'private.my_has_area(text)',
    'private.my_has_sector(text)', 'private.member_in_my_areas(text, date, date)', 'private.gestor_manages(text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- ---------------------------------------------------------------------
-- 4. Sincronização entre colocações e enfermaria actual
-- ---------------------------------------------------------------------
-- Recalcula members.sector a partir da colocação em vigor hoje (ou, na falta dela, da mais recente já iniciada).
create or replace function private.refresh_member_sector(p_member text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sector text;
begin
  select ma.sector_id into v_sector
  from public.member_assignments ma
  where ma.member_id = p_member and ma.start_date <= current_date
  order by (ma.end_date is null or ma.end_date >= current_date) desc, ma.start_date desc
  limit 1;
  if v_sector is null then
    select ma.sector_id into v_sector from public.member_assignments ma
    where ma.member_id = p_member order by ma.start_date asc limit 1;
  end if;
  if v_sector is not null then
    -- Consequência de uma colocação, não uma edição da ficha: fica fora da auditoria (v2.21.0).
    perform set_config('gpmi.skip_audit', '1', true);
    update public.members set sector = v_sector where id = p_member and sector is distinct from v_sector;
    if not private.flag('restoring') then perform set_config('gpmi.skip_audit', '', true); end if;
  end if;
end;
$$;
revoke execute on function private.refresh_member_sector(text) from public, anon, authenticated;

create or replace function private.after_assignment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  perform private.refresh_member_sector(coalesce(new.member_id, old.member_id));
  if tg_op = 'UPDATE' and new.member_id <> old.member_id then
    perform private.refresh_member_sector(old.member_id);
  end if;
  return null;
end;
$$;
revoke execute on function private.after_assignment_change() from public, anon;

drop trigger if exists after_assignment_change on public.member_assignments;
create trigger after_assignment_change
  after insert or update or delete on public.member_assignments
  for each row execute function private.after_assignment_change();

-- Quando a enfermaria é escolhida directamente na ficha da pessoa, regista-se a colocação correspondente.
create or replace function private.after_member_sector_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_start date;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  -- A colocação resulta da ficha, cuja alteração já fica registada na auditoria (v2.21.0).
  perform set_config('gpmi.skip_audit', '1', true);
  if tg_op = 'INSERT' then
    v_start := coalesce(new.stay_start_date, (new.created_at at time zone 'Europe/Lisbon')::date, current_date);
    insert into public.member_assignments (member_id, sector_id, start_date, notes)
    values (new.id, new.sector, v_start, 'Colocação inicial');
  elsif new.sector is distinct from old.sector then
    update public.member_assignments
       set end_date = greatest(start_date, current_date - 1)
     where member_id = new.id and (end_date is null or end_date >= current_date) and start_date < current_date;
    delete from public.member_assignments
     where member_id = new.id and start_date = current_date;
    insert into public.member_assignments (member_id, sector_id, start_date, notes)
    values (new.id, new.sector, current_date, 'Mudança de enfermaria');
  end if;
  if not private.flag('restoring') then perform set_config('gpmi.skip_audit', '', true); end if;
  return null;
end;
$$;
revoke execute on function private.after_member_sector_change() from public, anon;

drop trigger if exists after_member_sector_change on public.members;
create trigger after_member_sector_change
  after insert or update of sector on public.members
  for each row execute function private.after_member_sector_change();

-- Actualiza as enfermarias actuais de todas as pessoas (mudanças agendadas que entraram hoje em vigor).
-- Chamada pela app ao arrancar; barata e sem efeitos quando nada mudou.
create or replace function public.refresh_current_sectors()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  if (select private.get_my_role()) is null then
    return 0;
  end if;
  for r in
    select distinct ma.member_id from public.member_assignments ma
    join public.members m on m.id = ma.member_id
    where ma.start_date <= current_date and (ma.end_date is null or ma.end_date >= current_date)
      and ma.sector_id <> m.sector
  loop
    perform private.refresh_member_sector(r.member_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.refresh_current_sectors() from public, anon;
grant execute on function public.refresh_current_sectors() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Associação de contas e dados agregados
-- ---------------------------------------------------------------------
-- Associa o utilizador autenticado ao registo de pessoa pelo e-mail.
-- Numa instalação nova (sem pessoas) o primeiro utilizador é criado como Administrador na Direção.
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
  event text not null, -- ausência: novo, decisao, pedido, decisao_pedido; dias de férias: dias, decisao_dias
  stamp timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (absence_id, event, stamp)
);
alter table public.absence_notifications drop constraint if exists absence_notifications_event_check; -- v2.23.0: mais avisos
alter table public.absence_notifications enable row level security;
revoke all on public.absence_notifications from anon, authenticated;
grant select, delete on public.absence_notifications to service_role; -- v3.0.3: a função «notificar» retira o registo de um aviso que não chegou a seguir

-- (v3.1.0) Não devolve o motivo da ausência nem as notas: os e-mails remetem para a app.
create or replace function public.absence_notification_payload(p_absence text, p_event text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.absences;
  v public.vacation_entitlements;
  m public.members;
  v_area text;
  v_stamp timestamptz;
  v_to jsonb;
  v_n integer;
  v_from date;
  v_until date;
begin
  if not coalesce((select email_notifications from public.app_settings where id = 1), false) then
    return jsonb_build_object('skip', 'desligadas');
  end if;
  if p_event in ('dias', 'decisao_dias') then
    -- Dias de férias de um ano (v2.23.0): p_absence é o identificador do registo em vacation_entitlements.
    select * into v from public.vacation_entitlements where id = p_absence;
    if not found then return jsonb_build_object('skip', 'registo inexistente'); end if;
    v_stamp := case when p_event = 'dias' then v.proposed_at else v.decided_at end;
    v_from := make_date(v.year, 1, 1);
    v_until := make_date(v.year, 12, 31);
  else
    select * into a from public.absences where id = p_absence;
    if not found then return jsonb_build_object('skip', 'pedido inexistente'); end if;
    v_from := a.start_date;
    v_until := a.end_date;
    if p_event = 'novo' then
      v_stamp := case when a.status = 'pendente' then a.created_at end;
    elsif p_event = 'decisao' then
      v_stamp := case when a.status in ('aprovada', 'rejeitada') then a.decided_at end;
    elsif p_event = 'pedido' then
      v_stamp := case when a.change_type is not null then a.change_at end;
    elsif p_event = 'decisao_pedido' then
      v_stamp := case when a.change_result is not null then a.decided_at end;
    else
      raise exception 'Evento desconhecido';
    end if;
  end if;
  if v_stamp is null or v_stamp < now() - interval '15 minutes' then
    return jsonb_build_object('skip', 'sem pedido ou decisão recente');
  end if;
  select * into m from public.members where id = coalesce(a.member_id, v.member_id);
  v_area := private.sector_area(m.sector);
  if p_event in ('novo', 'pedido', 'dias') then
    -- Quem decide: Administradores; Coordenadores da área da pessoa (se esta não for Administrador nem Coordenador);
    -- Gestores de Sector da enfermaria da pessoa (idem; não validam os dias de férias). Nunca a própria pessoa.
    select coalesce(jsonb_agg(distinct jsonb_build_object('email', lower(x.email), 'name', x.name)), '[]'::jsonb) into v_to
      from public.members x
     where x.active and x.user_id is not null and coalesce(x.email, '') <> '' and x.id <> m.id
       and (
         x.role = 'administrador'
         or (x.role = 'coordenador' and m.role not in ('administrador', 'coordenador') and exists (
               select 1 from (
                 select private.sector_area(x.sector) as ar where x.team_member
                 union all select substr(sc, 6) from unnest(x.access_scopes) sc where sc like 'area:%'
               ) t where t.ar is not null and private.member_in_area(m.id, t.ar, v_from, v_until)))
         or (p_event <> 'dias' and x.role = 'gestor_sector' and m.role not in ('administrador', 'coordenador') and (
               (x.team_member and x.sector = m.sector)
               or ('sector:' || m.sector) = any(x.access_scopes)
               or ('area:' || coalesce(v_area, '')) = any(x.access_scopes)))
       );
  elsif m.user_id is null or coalesce(m.email, '') = '' then
    v_to := '[]'::jsonb;
  else
    v_to := jsonb_build_array(jsonb_build_object('email', lower(m.email), 'name', m.name));
  end if;
  insert into public.absence_notifications (absence_id, event, stamp) values (p_absence, p_event, v_stamp)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('skip', 'já enviado'); end if;
  if v.id is not null then
    return jsonb_build_object('to', v_to, 'member', m.name, 'sector', m.sector, 'year', v.year,
      'days', case when p_event = 'dias' then v.proposed_days else v.days end,
      'carried', case when p_event = 'dias' then v.proposed_carried else v.carried end,
      'decisionNote', case when v.decision_note <> '' then 'Consulte a app.' else '' end);
  end if;
  return jsonb_build_object(
    'to', v_to,
    'member', m.name,
    'sector', m.sector,
    'start', a.start_date,
    'end', a.end_date,
    'period', a.period,
    'status', a.status,
    'changeType', a.change_type, 'changeStart', a.change_start, 'changeEnd', a.change_end, 'changePeriod', a.change_period,
    'changeResult', a.change_result
  );
end;
$$;
revoke execute on function public.absence_notification_payload(text, text) from public, anon, authenticated;
grant execute on function public.absence_notification_payload(text, text) to service_role;

-- (v3.1.0) Quem fez a noite de urgência em cada data, depois das trocas (igual a App.Duty.list). Serve para não contar como
-- presente, no dia útil seguinte, quem saiu de uma noite.
create or replace function private.night_workers(p_from date, p_to date)
returns table (member_id text, night date) language plpgsql stable security definer set search_path = '' as $$
declare
  v_keys text[];
  w record;
  v_pre text;
  i integer;
begin
  select array_agg(k) into v_keys from (
    select d.service || '|' || coalesce(d.unit, '') || '|' || d.shift_date || '|' ||
           case when d.member_id is not null then 'm:' || d.member_id else 'n:' || private.duty_key(d.person_name) end as k
      from public.duty_shifts d where d.shift = 'noite' and d.shift_date between p_from and p_to
    union all
    select 'externa||' || g.d::date || '|m:' || t.member_id
      from public.duty_rotation r
      cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g(d)
      join public.duty_teams t on t.start_date <= g.d::date and (t.end_date is null or t.end_date >= g.d::date)
      join public.members m on m.id = t.member_id and m.active
     where r.id = 1
       and t.team::text = r.pairs -> (mod(mod(g.d::date - r.start_date, jsonb_array_length(r.pairs)) + jsonb_array_length(r.pairs), jsonb_array_length(r.pairs))) ->> 1
  ) x;
  for w in select * from public.duty_swaps s where s.shift = 'noite' and s.shift_date between p_from and p_to order by s.created_at, s.id loop
    v_pre := w.service || '|' || coalesce(w.unit, '') || '|' || w.shift_date || '|';
    i := array_position(v_keys, v_pre || case when w.out_member_id is not null then 'm:' || w.out_member_id else 'n:' || private.duty_key(w.out_name) end);
    if i is not null then
      v_keys[i] := v_pre || case when w.in_member_id is not null then 'm:' || w.in_member_id else 'n:' || private.duty_key(w.in_name) end;
    end if;
  end loop;
  return query select distinct substr(split_part(k, '|', 4), 3), split_part(k, '|', 3)::date
    from unnest(v_keys) k where split_part(k, '|', 4) like 'm:%';
end;
$$;
revoke execute on function private.night_workers(date, date) from public, anon, authenticated;

-- Dados anónimos da enfermaria para o perfil Membro (sem nomes, e-mails ou notas; v2.20.0: também sem o motivo da ausência)
create or replace function public.get_anonymous_aggregates()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
  v_my_id text := private.get_my_member_id();
  v_my_sector text := private.get_my_sector();
  v_members jsonb;
  v_absences jsonb;
  v_nights jsonb;
begin
  if v_role is distinct from 'membro' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb, 'nights', '[]'::jsonb);
  end if;
  with anon_pool as (
    select m.id as real_id, 'anon-' || row_number() over (order by m.id)::text as anon_id,
           m.sector, m.category, m.stay_start_date, m.stay_end_date, m.active
    from public.members m
    where m.active = true and m.team_member and m.role not in ('administrador', 'coordenador')
      and m.sector = v_my_sector and m.id <> coalesce(v_my_id, '')
  ),
  anon_abs as (
    select 'anon-abs-' || row_number() over (order by a.id)::text as anon_abs_id, p2.anon_id,
           a.start_date, a.end_date, a.period, a.status
    from public.absences a join anon_pool p2 on p2.real_id = a.member_id
    where a.status <> 'rejeitada'
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('id', p.anon_id, 'sector', p.sector, 'category', p.category,
      'stayStartDate', p.stay_start_date, 'stayEndDate', p.stay_end_date, 'active', p.active, 'isAnonymous', true)) from anon_pool p), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', ab.anon_abs_id, 'memberId', ab.anon_id, 'startDate', ab.start_date,
      'endDate', ab.end_date, 'period', ab.period, 'reason', 'Ausência', 'status', ab.status, 'isAnonymous', true)) from anon_abs ab), '[]'::jsonb),
    -- (v3.1.0) Noites de urgência, para descontar o descanso do dia útil seguinte.
    coalesce((select jsonb_agg(jsonb_build_object('memberId', coalesce(p.anon_id, n.member_id), 'date', n.night))
      from private.night_workers(date_trunc('year', current_date - interval '1 year')::date, (date_trunc('year', current_date) + interval '2 years')::date) n
      left join anon_pool p on p.real_id = n.member_id
      where p.anon_id is not null or n.member_id = v_my_id), '[]'::jsonb)
  into v_members, v_absences, v_nights;
  return jsonb_build_object('members', v_members, 'absences', v_absences, 'nights', v_nights);
end;
$$;
revoke execute on function public.get_anonymous_aggregates() from public, anon;
grant execute on function public.get_anonymous_aggregates() to authenticated;

-- Diretório da enfermaria. Membro Plus (v2.14.0): pessoas do seu sector só com o nome (e, nos Internos e Alunos, os números de
-- identificação) e as ausências com o motivo (v3.0.1), sem as notas e só as dos períodos em que a pessoa esteve na enfermaria (v3.1.0).
-- Consulta (v3.1.0): ausências e dias de férias dos colegas sem as notas (lê as pessoas diretamente da tabela).
-- Todos, e também o Gestor de Sector: as noites de urgência, para descontar o descanso do dia útil seguinte.
create or replace function public.get_sector_directory()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
  v_my_id text := private.get_my_member_id();
  v_nights jsonb;
begin
  if v_role is null or v_role not in ('membro_plus', 'gestor_sector', 'consulta') then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb, 'nights', '[]'::jsonb);
  end if;
  v_nights := coalesce((
    select jsonb_agg(jsonb_build_object('memberId', n.member_id, 'date', n.night))
      from private.night_workers(date_trunc('year', current_date - interval '1 year')::date, (date_trunc('year', current_date) + interval '2 years')::date) n
     where n.member_id = v_my_id or private.same_sector_member(n.member_id)), '[]'::jsonb);
  if v_role = 'gestor_sector' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb, 'nights', v_nights);
  end if;
  if v_role = 'consulta' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb, 'nights', v_nights,
      'absenceRows', coalesce((
        select jsonb_agg(to_jsonb(a) || jsonb_build_object('notes', '', 'decision_note', '', 'change_note', ''))
          from public.absences a
         where a.member_id is distinct from v_my_id
           and (private.same_sector_member(a.member_id) or ((select private.i_am_dir()) and private.member_in_dir(a.member_id, a.start_date, a.end_date)))), '[]'::jsonb),
      'vacationRows', coalesce((
        select jsonb_agg(to_jsonb(v) || jsonb_build_object('proposed_note', '', 'decision_note', ''))
          from public.vacation_entitlements v
         where v.member_id is distinct from v_my_id
           and (private.same_sector_member(v.member_id)
             or ((select private.i_am_dir()) and private.member_in_dir(v.member_id, make_date(v.year, 1, 1), make_date(v.year, 12, 31))))), '[]'::jsonb));
  end if;
  return jsonb_build_object(
    'nights', v_nights,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'title', m.title, 'name', m.name, 'sector', m.sector, 'category', m.category,
        'stayStartDate', m.stay_start_date, 'stayEndDate', m.stay_end_date, 'active', m.active,
        'internStartDate', case when m.category in ('Interno Formação Específica', 'Interno Formação Geral') then m.intern_start_date end,
        'mecanografico', case when m.category in ('Interno Formação Específica', 'Interno Formação Geral', 'Aluno') then m.mecanografico else '' end,
        'omNumber', case when m.category in ('Interno Formação Específica', 'Interno Formação Geral', 'Aluno') then m.om_number else '' end,
        'studentNumber', case when m.category = 'Aluno' then m.student_number else '' end,
        'medicalSchool', case when m.category = 'Aluno' then m.medical_school else '' end,
        'isLimited', true) order by m.name)
      from public.members m
      where m.team_member and m.role not in ('administrador', 'coordenador')
        and private.my_has_sector(m.sector) and m.id is distinct from v_my_id), '[]'::jsonb),
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'memberId', a.member_id, 'startDate', a.start_date, 'endDate', a.end_date,
        'period', a.period, 'reason', a.reason, 'status', a.status, 'notes', '', 'isMasked', true))
      from public.absences a join public.members m on m.id = a.member_id
      where a.status <> 'rejeitada' and m.team_member and m.role not in ('administrador', 'coordenador')
        and private.my_has_sector(m.sector) and private.member_in_my_sectors(m.id, a.start_date, a.end_date) and m.id is distinct from v_my_id), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.get_sector_directory() from public, anon;
grant execute on function public.get_sector_directory() to authenticated;

-- Vista do Serviço para coordenadores e administradores: quem está ausente em todas as áreas.
-- Só nome, categoria, área, enfermaria e ausências aprovadas, com o motivo (v3.1.0).
create or replace function public.get_service_overview(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
begin
  if v_role is null or v_role not in ('administrador', 'coordenador') then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb);
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Intervalo inválido (máximo de 400 dias).';
  end if;
  return jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'name', m.name, 'category', m.category,
        'sector', m.sector, 'area', s.area_id, 'role', m.role,
        'stayStartDate', m.stay_start_date, 'stayEndDate', m.stay_end_date) order by s.sort_order, m.name)
      from public.members m join public.sectors s on s.id = m.sector
      where m.active = true and m.role <> 'sem_acesso' and m.team_member), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', ma.member_id, 'sectorId', ma.sector_id,
        'startDate', ma.start_date, 'endDate', ma.end_date))
      from public.member_assignments ma
      where ma.start_date <= p_to and (ma.end_date is null or ma.end_date >= p_from)), '[]'::jsonb),
    -- (v3.1.0) Administradores e Coordenadores vêem o motivo de todas as ausências, em todas as áreas.
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', a.member_id, 'startDate', a.start_date, 'endDate', a.end_date,
        'period', a.period,
        'reason', a.reason))
      from public.absences a join public.members m on m.id = a.member_id
      where a.status = 'aprovada' and m.active = true and m.team_member and a.start_date <= p_to and a.end_date >= p_from), '[]'::jsonb),
    -- Mínimos de cobertura por enfermaria e categoria (e total), para o painel de cobertura por área. Sem dados pessoais.
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object('sector', r.sector, 'category', r.category, 'minPresent', r.min_present))
      from public.coverage_rules r where r.min_present > 0), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.get_service_overview(date, date) from public, anon;
grant execute on function public.get_service_overview(date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Permissões da Data API e Row Level Security (RLS)
-- ---------------------------------------------------------------------
-- Perfis: administrador (todo o Serviço) · coordenador (altera a sua área; consulta todas) · gestor_sector, membro_plus, consulta (a sua enfermaria)
--         · membro (apenas o próprio) · sem_acesso.
revoke all on public.areas, public.sectors, public.members, public.member_assignments, public.absences, public.coverage_rules,
  public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations, public.audit_logs from anon;
revoke all on public.vacation_entitlements from anon, authenticated;
grant select, insert, update, delete on public.vacation_entitlements to authenticated;
revoke all on public.duty_shifts, public.duty_swaps, public.duty_teams, public.duty_rotation from anon, authenticated;
grant select, insert, update, delete on public.duty_shifts, public.duty_swaps, public.duty_teams, public.duty_rotation to authenticated;
grant select, insert, update, delete on public.areas, public.sectors, public.members, public.member_assignments, public.absences,
  public.coverage_rules, public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations to authenticated;
grant select on public.audit_logs to authenticated;
revoke insert on public.audit_logs from authenticated; -- v2.21.0: só a base de dados escreve na auditoria

do $$
declare t text; pol record;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations', 'vacation_entitlements',
                           'duty_shifts', 'duty_swaps', 'duty_teams', 'duty_rotation', 'audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
  end loop;
end
$$;

-- ÁREAS e SETORES: todos os utilizadores com acesso lêem; só administradores alteram.
create policy areas_select on public.areas for select to authenticated
  using ((select private.get_my_role()) is not null);
create policy areas_write on public.areas for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy sectors_select on public.sectors for select to authenticated
  using ((select private.get_my_role()) is not null);
create policy sectors_write on public.sectors for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- PESSOAS
create policy members_select on public.members for select to authenticated
  using (
    (select private.is_admin())
    or id = (select private.get_my_member_id())
    or private.coord_sees(id)
    or ((select private.i_am_dir()) and private.member_in_dir(id, current_date - 730, date '9999-12-31'))
    or (
      (select private.get_my_role()) in ('gestor_sector', 'consulta')
      and role not in ('administrador', 'coordenador')
      and private.my_has_sector(sector)
    )
  );
-- (v2.14.0) O Membro Plus já não lê a tabela de pessoas da enfermaria: recebe só nomes (e, nos Internos e Alunos,
-- a identificação) através de public.get_sector_directory().

-- O coordenador cria e altera pessoas da sua área com perfis até Gestor de Setor;
-- na sua própria ficha não pode mudar de perfil nem de área.
create policy members_insert on public.members for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.get_my_role()) = 'coordenador'
      and private.my_has_area(private.sector_area(sector))
      and role in ('gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso')
    )
    -- (v3.0.2) A app grava com «upsert», que também passa por esta regra: o Coordenador pode gravar a sua própria ficha.
    or (
      (select private.get_my_role()) = 'coordenador'
      and id = (select private.get_my_member_id())
      and role = 'coordenador'
      and private.my_has_area(private.sector_area(sector))
    )
    -- (v2.14.0) O Gestor de Sector acrescenta pessoas ao seu sector, com perfis até Membro Plus.
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and private.my_has_sector(sector)
      and role in ('membro_plus', 'membro', 'consulta', 'sem_acesso')
    )
  );

create policy members_update on public.members for update to authenticated
  using (
    (select private.is_admin())
    or id = (select private.get_my_member_id()) and (select private.get_my_role()) = 'coordenador'
    or private.coord_manages(id, current_date, current_date)
    or private.gestor_manages(id)
  )
  with check (
    (select private.is_admin())
    or (
      (select private.get_my_role()) = 'coordenador'
      and private.my_has_area(private.sector_area(sector))
      and (
        (id = (select private.get_my_member_id()) and role = 'coordenador')
        or (id <> (select private.get_my_member_id()) and role in ('gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso'))
      )
    )
    -- (v2.14.0) O Gestor de Sector altera pessoas do seu sector (perfis até Membro Plus) e só as move dentro do seu sector.
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and id <> (select private.get_my_member_id())
      and private.my_has_sector(sector)
      and role in ('membro_plus', 'membro', 'consulta', 'sem_acesso')
    )
  );

create policy members_delete on public.members for delete to authenticated
  using (
    (select private.is_admin())
    or (id <> (select private.get_my_member_id()) and private.coord_manages(id, current_date, current_date))
    or private.gestor_manages(id)
  );

-- COLOCAÇÕES
create policy assignments_select on public.member_assignments for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or private.coord_sees(member_id)
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, current_date - 730, date '9999-12-31'))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id))
  );

-- O coordenador regista colocações de pessoas que estão (ou estiveram) na sua área,
-- incluindo a mudança para outra área; só altera ou apaga colocações na sua área.
create policy assignments_insert on public.member_assignments for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      member_id <> (select private.get_my_member_id())
      and private.coord_manages(member_id, current_date - 730, date '9999-12-31')
    )
  );

create policy assignments_update on public.member_assignments for update to authenticated
  using (
    (select private.is_admin())
    or (
      member_id <> (select private.get_my_member_id())
      and private.my_has_area(private.sector_area(sector_id))
      and private.coord_manages(member_id, current_date - 730, date '9999-12-31')
    )
  )
  with check (
    (select private.is_admin())
    or (
      member_id <> (select private.get_my_member_id())
      and private.coord_manages(member_id, current_date - 730, date '9999-12-31')
    )
  );

create policy assignments_delete on public.member_assignments for delete to authenticated
  using (
    (select private.is_admin())
    or (
      member_id <> (select private.get_my_member_id())
      and private.my_has_area(private.sector_area(sector_id))
      and private.coord_manages(member_id, current_date - 730, date '9999-12-31')
    )
  );

-- AUSÊNCIAS: o coordenador consulta as ausências de todas as áreas e gere as das pessoas que estavam na sua área nas datas pedidas.
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.get_my_role()) = 'gestor_sector' and (select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
  );
-- O Membro Plus (v3.0.1) e o perfil Consulta (v3.1.0) vêem as ausências da enfermaria com o motivo, mas sem as notas,
-- através de public.get_sector_directory().

-- (v2.20.0) O Gestor de Sector gere as ausências dos colegas, nunca as suas: essas seguem a regra geral (pedido pendente).
create policy absences_insert on public.absences for insert to authenticated
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (
      (select private.get_my_role()) in ('membro', 'membro_plus', 'gestor_sector', 'consulta', 'coordenador')
      and member_id = (select private.get_my_member_id())
      and status = 'pendente'
    )
  );

create policy absences_update on public.absences for update to authenticated
  using (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  )
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

create policy absences_delete on public.absences for delete to authenticated
  using (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

-- DIAS DE FÉRIAS POR ANO (v2.22.0): consulta quem consulta as ausências; altera e valida quem gere a pessoa nesse ano
-- (Administradores e o Coordenador da área). A própria pessoa preenche os seus através de public.propose_vacation_days().
create policy vacation_select on public.vacation_entitlements for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.get_my_role()) = 'gestor_sector' and (select private.i_am_dir()) and private.member_in_dir(member_id, make_date(year, 1, 1), make_date(year, 12, 31)))
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
  );
create policy vacation_write on public.vacation_entitlements for all to authenticated
  using ((select private.is_admin()) or private.coord_manages(member_id, make_date(year, 1, 1), make_date(year, 12, 31)))
  with check ((select private.is_admin()) or private.coord_manages(member_id, make_date(year, 1, 1), make_date(year, 12, 31)));

-- ESCALAS (v2.23.0). public.import_duty_month() substitui a escala de uma UI num mês inteiro; desde a v2.25.0, também se altera turno a turno.
create policy duty_shifts_select on public.duty_shifts for select to authenticated
  using ((select private.sees_duty()) or member_id = (select private.get_my_member_id())
    or ((select private.get_my_role()) = 'consulta' and private.same_sector_member(member_id)));
create policy duty_shifts_write on public.duty_shifts for all to authenticated
  using ((select private.manages_duty())) with check ((select private.manages_duty()));
create policy duty_swaps_select on public.duty_swaps for select to authenticated
  using ((select private.sees_duty()) or (select private.get_my_member_id()) in (out_member_id, in_member_id)
    or ((select private.get_my_role()) = 'consulta' and (private.same_sector_member(out_member_id) or private.same_sector_member(in_member_id))));
create policy duty_swaps_write on public.duty_swaps for all to authenticated
  using ((select private.manages_duty())) with check ((select private.manages_duty()));
-- Ligações às folhas: quem gere as escalas e os Coordenadores (a ligação dá acesso à folha). Escrevem-nas apenas as funções da secção 9 (v2.28.0).
alter table public.duty_links enable row level security;
alter table public.duty_sheet_changes enable row level security;
revoke all on public.duty_links, public.duty_sheet_changes from anon, authenticated;
grant select on public.duty_links, public.duty_sheet_changes to authenticated;
drop policy if exists duty_links_select on public.duty_links;
create policy duty_links_select on public.duty_links for select to authenticated
  using ((select private.manages_duty()) or (select private.get_my_role()) = 'coordenador');
drop policy if exists duty_sheet_changes_select on public.duty_sheet_changes;
create policy duty_sheet_changes_select on public.duty_sheet_changes for select to authenticated
  using ((select private.sees_duty()));
-- Equipas da Urgência Externa: consulta quem consulta a pessoa; altera quem gere a sua ficha.
create policy duty_teams_select on public.duty_teams for select to authenticated
  using ((select private.is_admin()) or member_id = (select private.get_my_member_id()) or (select private.get_my_role()) = 'coordenador'
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id)));
create policy duty_teams_write on public.duty_teams for all to authenticated
  using ((select private.is_admin()) or private.coord_manages(member_id, start_date, coalesce(end_date, 'infinity')) or private.gestor_manages(member_id))
  with check ((select private.is_admin()) or private.coord_manages(member_id, start_date, coalesce(end_date, 'infinity')) or private.gestor_manages(member_id));
create policy duty_rotation_select on public.duty_rotation for select to authenticated using ((select private.get_my_role()) <> 'sem_acesso');
create policy duty_rotation_write on public.duty_rotation for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- REGRAS DE COBERTURA (por enfermaria)
create policy rules_select on public.coverage_rules for select to authenticated
  using (
    (select private.is_admin())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.i_am_dir()) and private.is_dir_sector(sector))
    or (
      (select private.get_my_role()) is not null
      and not private.is_dir_sector(sector)
      and (
        private.my_has_area(private.sector_area(sector))
        or private.my_has_sector(sector)
      )
    )
  );
create policy rules_write on public.coverage_rules for all to authenticated
  using (
    (select private.is_admin())
    or ((select private.get_my_role()) = 'coordenador' and private.my_has_area(private.sector_area(sector)))
  )
  with check (
    (select private.is_admin())
    or ((select private.get_my_role()) = 'coordenador' and private.my_has_area(private.sector_area(sector)))
  );

-- DEFINIÇÕES GERAIS (feriados, alertas): comuns a todo o Serviço, geridas pelos administradores.
create policy settings_select on public.app_settings for select to authenticated
  using ((select private.get_my_role()) is not null);
create policy settings_write on public.app_settings for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ESTÁGIOS E AVALIAÇÕES DE INTERNOS / AVALIAÇÕES DE ALUNOS
-- Ver: administrador, coordenador da área, gestor/consulta/membro plus da enfermaria, o próprio (internos).
-- Alterar: administrador, coordenador da área, gestor da enfermaria (os dois últimos nunca em relação a si próprios; v3.0.2).
do $$
declare t text;
begin
  foreach t in array array['intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
    execute format($f$
      create policy %1$s_select on public.%1$I for select to authenticated
        using (
          (select private.is_admin())
          or private.coord_sees(member_id)
          or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id))
          or (%3$s and (select private.get_my_role()) = 'membro_plus' and private.same_sector_member(member_id))
          or (%2$s and member_id = (select private.get_my_member_id()))
        )$f$, t, case when t = 'student_evaluations' then 'false' else 'true' end,
        -- (v2.14.0) O Membro Plus vê os estágios da enfermaria, mas não as avaliações.
        case when t = 'intern_rotations' then 'true' else 'false' end);
    execute format($f$
      create policy %1$s_write on public.%1$I for all to authenticated
        using (
          (select private.is_admin())
          or (member_id <> (select private.get_my_member_id()) and private.coord_manages(member_id, current_date - 730, date '9999-12-31'))
          or ((select private.get_my_role()) = 'gestor_sector' and member_id <> (select private.get_my_member_id()) and private.same_sector_member(member_id))
        )
        with check (
          (select private.is_admin())
          or (member_id <> (select private.get_my_member_id()) and private.coord_manages(member_id, current_date - 730, date '9999-12-31'))
          or ((select private.get_my_role()) = 'gestor_sector' and member_id <> (select private.get_my_member_id()) and private.same_sector_member(member_id))
        )$f$, t);
  end loop;
end
$$;

-- REGISTO DE AUDITORIA
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select private.is_admin())
    or (select private.get_my_role()) = 'coordenador'
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and actor_role not in ('administrador', 'coordenador')
      and private.my_has_sector(sector)
    )
  );

-- ---------------------------------------------------------------------
-- 7. Segurança adicional
-- ---------------------------------------------------------------------
-- (a) Só se podem registar contas com e-mails já inscritos na app (excepto numa instalação vazia).
create or replace function private.enforce_registered_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members) then
    return new;
  end if;
  if new.email is not null and exists (
    select 1 from public.members m
    where lower(m.email) = lower(new.email) and m.active = true and m.role <> 'sem_acesso'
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

-- (b) Autoria, área e enfermaria do registo de auditoria preenchidas pela base de dados.
create or replace function private.stamp_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_m public.members;
  v_title text;
  v_name text;
  v_area text;
begin
  -- Entradas criadas pela auditoria automática (private.write_audit): já vêm completas (v2.21.0).
  -- O mesmo para as alterações vindas de uma folha do Google, que não têm autor (v2.28.0).
  if pg_trigger_depth() > 1 or private.flag('sheet_audit') then
    return new;
  end if;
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
    if new.sector is null or new.sector = '' or not private.my_has_sector(new.sector) then
      new.sector := v_m.sector;
    end if;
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

drop trigger if exists stamp_audit_log on public.audit_logs;
create trigger stamp_audit_log
  before insert on public.audit_logs
  for each row execute function private.stamp_audit_log();

-- (c) Só um Administrador define quem é utilizador fora da equipa, a sua função, os âmbitos de acesso
--     adicionais e a data de convite (v2.9.0).
create or replace function private.protect_admin_member_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.team_member is distinct from true or coalesce(array_length(new.access_scopes, 1), 0) > 0
       or coalesce(new.job_title, '') <> '' or new.invited_at is not null then
      raise exception 'Apenas um Administrador cria utilizadores fora da equipa ou atribui âmbitos de acesso.' using errcode = '42501';
    end if;
  elsif new.team_member is distinct from old.team_member or new.access_scopes is distinct from old.access_scopes
     or new.job_title is distinct from old.job_title
     or (new.invited_at is distinct from old.invited_at
         and not (new.invited_at is null and new.user_id = auth.uid())) then
    raise exception 'Apenas um Administrador altera o tipo de utilizador, a função ou os âmbitos de acesso.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.protect_admin_member_fields() from public, anon;

drop trigger if exists protect_admin_member_fields on public.members;
create trigger protect_admin_member_fields
  before insert or update on public.members
  for each row execute function private.protect_admin_member_fields();

-- (d) Ausências sobrepostas (v2.20.0). Recusa uma ausência com dias (e turno) em comum com outra da mesma pessoa que
--     não esteja rejeitada. Excepções: um estágio pode coincidir com outra ausência (ex.: férias durante um estágio) e uma
--     baixa pode ser registada durante as férias (v3.1.0).
--     Só verifica quando a alteração pode criar a sobreposição: os registos antigos continuam a poder ser decididos.
create or replace function private.check_absence_overlap()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.absences;
begin
  if new.status = 'rejeitada' or private.flag('restoring') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- A app grava com «upsert»: se o registo já existe, a verificação faz-se no UPDATE que se segue.
    if exists (select 1 from public.absences a where a.id = new.id) then
      return new;
    end if;
  elsif new.member_id = old.member_id and new.start_date = old.start_date and new.end_date = old.end_date
    and new.period = old.period and new.reason = old.reason and old.status <> 'rejeitada' then
    return new;
  end if;
  -- Dois pedidos simultâneos para a mesma pessoa são tratados um de cada vez.
  perform pg_advisory_xact_lock(hashtextextended('absence:' || new.member_id, 0));
  select a.* into v from public.absences a
   where a.member_id = new.member_id and a.id <> new.id and a.status <> 'rejeitada'
     and a.start_date <= new.end_date and a.end_date >= new.start_date
     and (a.period = 'full' or new.period = 'full' or a.period = new.period)
     and (a.reason = 'Estágio') = (new.reason = 'Estágio')
     -- (v3.1.0) A baixa durante as férias regista-se; a app pede depois a correção das férias (public.correct_sick_vacation).
     and not (a.reason = 'Férias' and new.reason = 'Baixa/Atestado')
     and not (a.reason = 'Baixa/Atestado' and new.reason = 'Férias' and private.flag('sick_fix'))
   limit 1;
  if found then
    raise exception 'Já existe uma ausência desta pessoa nestas datas (de % a %). Altere as datas ou corrija primeiro o registo existente.',
      to_char(v.start_date, 'DD/MM/YYYY'), to_char(v.end_date, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_absence_overlap() from public, anon, authenticated;

drop trigger if exists check_absence_overlap on public.absences;
create trigger check_absence_overlap
  before insert or update on public.absences
  for each row execute function private.check_absence_overlap();

-- ---------------------------------------------------------------------
-- 9. Edição simultânea, auditoria automática e reposição de cópias (v2.21.0)
-- ---------------------------------------------------------------------
-- (a) Número de revisão de cada registo. A app envia a revisão que o utilizador tinha à frente; se entretanto outra
--     pessoa gravou, a base de dados recusa em vez de apagar em silêncio a alteração anterior.
do $$
declare t text;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations', 'vacation_entitlements',
                           'duty_shifts', 'duty_swaps', 'duty_teams'] loop
    execute format('alter table public.%I add column if not exists revision integer default 1', t);
  end loop;
end
$$;
alter table public.audit_logs add column if not exists changes jsonb not null default '[]'::jsonb;

-- Marcas internas de uma operação (só dentro da mesma transacção; inacessíveis pela Data API).
create or replace function private.flag(p_name text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('gpmi.' || p_name, true), '') = '1';
$$;
revoke execute on function private.flag(text) from public, anon, authenticated;

create or replace function private.track_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  -- Campos actualizados pela própria base de dados: não contam como uma edição.
  v_derived text[] := case tg_table_name
    when 'members' then array['revision', 'sector', 'user_id', 'invited_at']
    when 'app_settings' then array['revision', 'last_backup_at', 'last_backup_by']
    else array['revision'] end;
  v_exists boolean;
begin
  if tg_op = 'INSERT' then
    -- «Upsert» de um registo existente: a revisão enviada é verificada no UPDATE que se segue.
    execute format('select exists (select 1 from public.%I where id = $1.id)', tg_table_name) using new into v_exists;
    if v_exists then
      return new;
    end if;
    if coalesce(new.revision, 1) > 1 and not private.flag('restoring') then
      raise exception 'CONFLITO: Este registo foi entretanto apagado por outra pessoa. Feche esta janela e confirme a lista atualizada.' using errcode = 'P0001';
    end if;
    new.revision := 1;
    return new;
  end if;
  if private.flag('restoring') then
    new.revision := coalesce(old.revision, 1) + 1;
    return new;
  end if;
  if (to_jsonb(new) - v_derived) = (to_jsonb(old) - v_derived) then
    new.revision := old.revision;
    return new;
  end if;
  if coalesce(new.revision, 0) <> 0 and new.revision <> old.revision then
    raise exception 'CONFLITO: Outra pessoa alterou este registo enquanto o editava. Os dados já foram atualizados: feche esta janela, abra-a de novo, confirme o que mudou e volte a gravar.' using errcode = 'P0001';
  end if;
  new.revision := coalesce(old.revision, 1) + 1;
  return new;
end;
$$;
revoke execute on function private.track_revision() from public, anon, authenticated;

-- (b) Auditoria: é a base de dados que regista cada alteração, com o valor anterior e o novo. A app deixa de poder
--     escrever no registo, pelo que nenhuma alteração fica por registar e nenhuma entrada pode ser forjada.
create or replace function private.person_label(p_id text)
returns text language sql stable security definer set search_path = '' as $$
  select case
      when trim(m.title) in ('', 'Outro(a)') or position(trim(m.title) || ' ' in trim(m.name)) = 1 then trim(m.name)
      else trim(m.title) || ' ' || trim(m.name) end
    from public.members m where m.id = p_id;
$$;
revoke execute on function private.person_label(text) from public, anon, authenticated;

-- Nome de cada campo no registo de auditoria. Os campos que não constam daqui são internos e não se registam.
create or replace function private.audit_field_label(p_table text, p_key text)
returns text language sql immutable set search_path = '' as $$
  select ('{
    "members": {"title": "Título", "name": "Nome", "email": "E-mail", "sector": "Enfermaria", "category": "Categoria", "specialty": "Especialidade",
      "mecanografico": "N.º mecanográfico", "om_number": "N.º da Ordem", "medical_school": "Faculdade", "student_number": "N.º de aluno",
      "curricular_year": "Ano curricular", "role": "Perfil de acesso", "vacation_quota": "Dias de férias", "stay_start_date": "Início da permanência",
      "stay_end_date": "Fim da permanência", "intern_year": "Ano do internato", "intern_start_date": "Início do internato", "tutor_id": "Orientador/Tutor",
      "origin_service": "Serviço de origem", "training_notes": "Notas de formação", "active": "Activo", "team_member": "Membro da equipa",
      "job_title": "Função", "access_scopes": "Âmbitos de acesso", "user_id": "Conta de acesso", "invited_at": "Convite por aceitar"},
    "member_assignments": {"sector_id": "Enfermaria", "start_date": "Início", "end_date": "Fim", "notes": "Notas"},
    "absences": {"start_date": "Início", "end_date": "Fim", "period": "Período", "reason": "Razão", "status": "Estado", "notes": "Observações",
      "decision_note": "Nota da decisão", "change_type": "Pedido sobre a ausência aprovada", "change_start": "Novo início pedido",
      "change_end": "Novo fim pedido", "change_period": "Novo período pedido", "change_note": "Motivo do pedido"},
    "vacation_entitlements": {"year": "Ano", "days": "Dias do ano", "carried": "Dias de anos anteriores", "proposed_days": "Dias preenchidos pelo próprio",
      "proposed_carried": "Dias de anos anteriores preenchidos pelo próprio", "proposed_note": "Nota do próprio", "decision_note": "Nota da decisão"},
    "duty_shifts": {"service": "Urgência", "unit": "Grupo", "shift_date": "Data", "shift": "Turno", "slot": "Elemento", "member_id": "Pessoa", "person_name": "Nome na escala", "notes": "Notas"},
    "duty_swaps": {"service": "Urgência", "unit": "Grupo", "shift_date": "Data", "shift": "Turno", "out_member_id": "Sai", "out_name": "Sai (nome)",
      "in_member_id": "Entra", "in_name": "Entra (de fora do Serviço)", "notes": "Notas"},
    "duty_teams": {"team": "Equipa", "start_date": "Início", "end_date": "Fim"},
    "coverage_rules": {"category": "Categoria", "min_present": "Mínimo de presenças"},
    "app_settings": {"custom_holidays": "Feriados", "alert_only_working_days": "Alertas só em dias úteis",
      "idle_logout_minutes": "Minutos até terminar a sessão", "email_notifications": "Notificações por e-mail", "vacation_start_year": "Primeiro ano com férias transitadas",
      "vacation_carry_limit": "Data-limite das férias transitadas", "duty_areas": "Áreas com escalas"},
    "intern_rotations": {"title": "Estágio", "location": "Local", "rotation_type": "Tipo", "start_date": "Início", "end_date": "Fim", "notes": "Notas"},
    "intern_evaluations": {"evaluation_type": "Tipo", "residency_year": "Ano do internato", "subject": "Assunto", "evaluation_date": "Data",
      "jury_member_1": "Júri 1", "jury_member_2": "Júri 2", "jury_member_3": "Júri 3", "score": "Classificação", "notes": "Notas"},
    "student_evaluations": {"subject": "Assunto", "evaluation_date": "Data", "jury_member_1": "Júri 1", "jury_member_2": "Júri 2",
      "jury_member_3": "Júri 3", "score": "Classificação", "notes": "Notas"},
    "areas": {"name": "Nome", "color": "Cor", "active": "Activa"},
    "sectors": {"area_id": "Área", "label": "Nome", "color": "Cor", "active": "Activa"}
  }'::jsonb) -> p_table ->> p_key;
$$;
revoke execute on function private.audit_field_label(text, text) from public, anon, authenticated;

create or replace function private.audit_value(p_key text, p_val jsonb)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := p_val #>> '{}';
begin
  if v is null or v = '' or v = '[]' then return '—'; end if;
  if p_key = 'user_id' then return 'ligada'; end if;
  if jsonb_typeof(p_val) = 'number' then return replace(regexp_replace(v, '\.0+$', ''), '.', ','); end if;
  if p_key in ('tutor_id', 'member_id', 'out_member_id', 'in_member_id') then return coalesce(private.person_label(v), '(ficha apagada)'); end if;
  if jsonb_typeof(p_val) = 'boolean' then return case when v = 'true' then 'Sim' else 'Não' end; end if;
  if p_key = 'invited_at' then return to_char(v::timestamptz at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI'); end if;
  if p_key like '%\_date' or p_key in ('change_start', 'change_end') then return to_char(v::date, 'DD/MM/YYYY'); end if;
  if p_key = 'custom_holidays' then
    return coalesce((select string_agg(coalesce(h ->> 'name', '?') || ' (' || coalesce(h ->> 'date', h ->> 'monthDay', '?') || ')', ', ')
                       from jsonb_array_elements(p_val) h), '—');
  end if;
  if p_key in ('access_scopes', 'duty_areas') then return (select string_agg(x, ', ') from jsonb_array_elements_text(p_val) x); end if;
  return left(coalesce(case p_key
    when 'service' then ('{"interna": "Interna", "externa": "Externa"}'::jsonb) ->> v
    when 'shift' then ('{"dia": "Dia", "noite": "Noite"}'::jsonb) ->> v
    when 'change_type' then ('{"cancelar": "Cancelar", "alterar": "Alterar as datas"}'::jsonb) ->> v
    when 'vacation_carry_limit' then substr(v, 4, 2) || '/' || substr(v, 1, 2)
    when 'period' then ('{"full": "Dia completo", "morning": "Manhã", "afternoon": "Tarde"}'::jsonb) ->> v
    when 'change_period' then ('{"full": "Dia completo", "morning": "Manhã", "afternoon": "Tarde"}'::jsonb) ->> v
    when 'status' then initcap(v)
    when 'role' then ('{"administrador": "Administrador", "coordenador": "Coordenador de Área", "gestor_sector": "Gestor de Sector",
      "membro_plus": "Membro Plus", "membro": "Membro Clássico", "consulta": "Consulta", "sem_acesso": "Sem Acesso"}'::jsonb) ->> v
    when 'rotation_type' then initcap(v)
    when 'evaluation_type' then ('{"anual": "Anual", "estagio_externo": "Estágio externo", "estagio": "Estágio"}'::jsonb) ->> v
  end, v), 500);
end;
$$;
revoke execute on function private.audit_value(text, jsonb) from public, anon, authenticated;

create or replace function private.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changes jsonb := '[]'::jsonb;
  v_action text := case tg_op when 'INSERT' then 'criar' when 'UPDATE' then 'editar' else 'eliminar' end;
  v_entity text;
  v_member text := case when tg_table_name = 'members' then v_row ->> 'id' when tg_table_name = 'duty_swaps' then v_row ->> 'out_member_id' else v_row ->> 'member_id' end;
  v_person text;
  v_sector text := '';
  v_area text;
  v_what text;
  v_dates text;
  v_actor public.members;
begin
  if private.flag('skip_audit') then return null; end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(jsonb_build_object('field', l.label,
             'old', private.audit_value(n.key, v_old -> n.key), 'new', private.audit_value(n.key, n.value)) order by n.key), '[]'::jsonb)
      into v_changes
      from jsonb_each(v_new) n
      cross join lateral (select private.audit_field_label(tg_table_name, n.key) as label) l
     where l.label is not null and n.value is distinct from v_old -> n.key;
    if v_changes = '[]'::jsonb then return null; end if;
  elsif tg_op = 'DELETE' and tg_table_name <> 'members' then
    -- Do que foi apagado fica o conteúdo. Na eliminação de uma ficha guarda-se só o nome (protecção de dados).
    select coalesce(jsonb_agg(jsonb_build_object('field', l.label, 'old', private.audit_value(o.key, o.value), 'new', '—') order by o.key), '[]'::jsonb)
      into v_changes
      from jsonb_each(v_old) o
      cross join lateral (select private.audit_field_label(tg_table_name, o.key) as label) l
     where l.label is not null and private.audit_value(o.key, o.value) <> '—';
  end if;

  if v_member is not null then
    if tg_table_name = 'members' then
      v_person := case when trim(v_row ->> 'title') in ('', 'Outro(a)') then trim(v_row ->> 'name')
        else trim(v_row ->> 'title') || ' ' || trim(v_row ->> 'name') end;
      v_sector := v_row ->> 'sector';
    else
      select private.person_label(m.id), m.sector into v_person, v_sector from public.members m where m.id = v_member;
      -- Registos apagados por arrasto, ao eliminar a ficha da pessoa: basta a entrada da ficha.
      if not found then return null; end if;
    end if;
  end if;
  v_dates := case when v_row ? 'start_date' then
    ' (' || to_char((v_row ->> 'start_date')::date, 'DD/MM/YYYY') ||
      coalesce(' a ' || to_char((v_row ->> 'end_date')::date, 'DD/MM/YYYY'), ' em diante') || ')' else '' end;

  case tg_table_name
    when 'members' then
      v_entity := 'membro';
      v_what := 'Ficha de ' || v_person || ' (' || v_sector || ' · ' || (v_row ->> 'category') || ')';
    when 'member_assignments' then
      v_entity := 'colocacao';
      v_sector := v_row ->> 'sector_id';
      v_what := 'Colocação de ' || v_person || ' em ' || v_sector || v_dates;
    when 'absences' then
      v_entity := 'ausencia';
      if tg_op = 'UPDATE' and v_new ->> 'status' is distinct from v_old ->> 'status' then
        v_action := case v_new ->> 'status' when 'aprovada' then 'aprovar' when 'rejeitada' then 'rejeitar' else 'editar' end;
      end if;
      if tg_op = 'UPDATE' and v_old ->> 'cancelled_at' is null and v_new ->> 'cancelled_at' is not null then
        v_action := 'cancelar';
      end if;
      v_what := 'Ausência de ' || v_person || ': ' || (v_row ->> 'reason') || v_dates ||
        case when tg_op = 'UPDATE' then '' else ', ' || (v_row ->> 'status') end;
    when 'vacation_entitlements' then
      v_entity := 'ferias';
      v_what := 'Dias de férias de ' || v_person || ' em ' || (v_row ->> 'year');
    when 'duty_shifts' then
      v_entity := 'escala';
      v_what := case when v_row ->> 'service' = 'interna' then 'Turno de ' else 'Turno extra de ' end || coalesce(v_person, v_row ->> 'person_name') || ': Urgência ' || initcap(v_row ->> 'service') || coalesce(' ' || (v_row ->> 'unit'), '') || ', ' ||
        to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') || ' (' || (v_row ->> 'shift') || ')';
    when 'duty_swaps' then
      v_entity := 'troca';
      v_what := 'Troca na Urgência ' || initcap(v_row ->> 'service') || coalesce(' ' || (v_row ->> 'unit'), '') || ', ' || to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') ||
        ' (' || (v_row ->> 'shift') || '): sai ' || coalesce(v_person, v_row ->> 'out_name') || ', entra ' ||
        coalesce(private.person_label(v_row ->> 'in_member_id'), nullif(v_row ->> 'in_name', ''), 'pessoa de fora do Serviço');
    when 'duty_teams' then
      v_entity := 'equipa_urgencia';
      v_what := 'Equipa ' || (v_row ->> 'team') || ' da Urgência Externa de ' || v_person || v_dates;
    when 'coverage_rules' then
      v_entity := 'regra';
      v_sector := v_row ->> 'sector';
      v_what := 'Regra de cobertura de ' || v_sector || ' · ' ||
        case when v_row ->> 'category' = 'TOTAL' then 'Total' else v_row ->> 'category' end || ': mínimo ' || (v_row ->> 'min_present');
    when 'app_settings' then
      v_entity := 'definicoes';
      v_what := 'Definições do Serviço';
    when 'intern_rotations' then
      v_entity := 'estagio';
      v_what := 'Estágio de ' || v_person || ': ' || (v_row ->> 'title') || v_dates;
    when 'intern_evaluations' then
      v_entity := 'avaliacao';
      v_what := 'Avaliação de ' || v_person || ' (' || to_char((v_row ->> 'evaluation_date')::date, 'DD/MM/YYYY') || ')';
    when 'student_evaluations' then
      v_entity := 'avaliacao_aluno';
      v_what := 'Avaliação do aluno ' || v_person || ' (' || to_char((v_row ->> 'evaluation_date')::date, 'DD/MM/YYYY') || ')';
    when 'areas' then
      v_entity := 'area';
      v_what := 'Área ' || (v_row ->> 'id') || ': ' || (v_row ->> 'name');
    else
      v_entity := 'enfermaria';
      v_sector := v_row ->> 'id';
      v_what := 'Enfermaria ' || (v_row ->> 'id') || ': ' || (v_row ->> 'label');
  end case;

  select * into v_actor from public.members where user_id = auth.uid() limit 1;
  select area_id into v_area from public.sectors where id = v_sector;
  insert into public.audit_logs (actor_id, actor_name, actor_role, area, sector, action, entity_type, entity_id, summary, changes)
  values (v_actor.id, coalesce(private.person_label(v_actor.id), 'Sistema'), coalesce(v_actor.role, ''), coalesce(v_area, ''), coalesce(v_sector, ''),
          v_action, v_entity, v_row ->> 'id', v_what, v_changes);
  return null;
end;
$$;
revoke execute on function private.write_audit() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations', 'vacation_entitlements',
                           'duty_shifts', 'duty_swaps', 'duty_teams'] loop
    execute format('drop trigger if exists zz_track_revision on public.%I', t);
    execute format('create trigger zz_track_revision before insert or update on public.%I for each row execute function private.track_revision()', t);
    execute format('drop trigger if exists zz_write_audit on public.%I', t);
    execute format('create trigger zz_write_audit after insert or update or delete on public.%I for each row execute function private.write_audit()', t);
  end loop;
end
$$;

-- (c) Repor uma cópia de segurança (só Administradores). Tudo ou nada: se algo falhar, nada muda. As contas de acesso
--     existentes mantêm-se; as pessoas criadas depois da cópia são apagadas. O registo de auditoria conserva-se.
create or replace function public.restore_backup(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me text := (select private.get_my_member_id());
  v_removed integer;
  v_result jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Apenas um Administrador pode repor uma cópia de segurança.' using errcode = '42501';
  end if;
  if jsonb_typeof(p -> 'members') is distinct from 'array' or jsonb_array_length(p -> 'members') = 0
     or jsonb_typeof(p -> 'absences') is distinct from 'array' then
    raise exception 'A cópia de segurança não contém pessoas ou ausências.';
  end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'members') x
                  where x ->> 'id' = v_me and x ->> 'role' = 'administrador' and (x ->> 'active')::boolean) then
    raise exception 'Nesta cópia, a sua ficha não existe ou não é de Administrador: ao repô-la, perderia o acesso. Peça a outro Administrador que o faça.';
  end if;
  lock table public.areas, public.sectors, public.members, public.member_assignments, public.absences, public.coverage_rules, public.app_settings,
    public.intern_rotations, public.intern_evaluations, public.student_evaluations, public.vacation_entitlements,
    public.duty_shifts, public.duty_swaps, public.duty_teams, public.duty_rotation in share row exclusive mode;
  perform set_config('gpmi.skip_audit', '1', true), set_config('gpmi.restoring', '1', true);

  insert into public.areas (id, name, color, sort_order, active)
    select id, name, color, sort_order, active from jsonb_populate_recordset(null::public.areas, coalesce(p -> 'areas', '[]'::jsonb))
    on conflict (id) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order, active = excluded.active;
  insert into public.sectors (id, area_id, label, color, bg, is_coordination, sort_order, active)
    select id, area_id, label, color, bg, is_coordination, sort_order, active from jsonb_populate_recordset(null::public.sectors, coalesce(p -> 'sectors', '[]'::jsonb))
    on conflict (id) do update set area_id = excluded.area_id, label = excluded.label, color = excluded.color, bg = excluded.bg,
      is_coordination = excluded.is_coordination, sort_order = excluded.sort_order, active = excluded.active;

  delete from public.intern_evaluations where true;
  delete from public.student_evaluations where true;
  delete from public.intern_rotations where true;
  delete from public.absences where true;
  delete from public.members m where not exists (select 1 from jsonb_array_elements(p -> 'members') x where x ->> 'id' = m.id);
  get diagnostics v_removed = row_count;

  -- Os e-mails são únicos: libertam-se primeiro os que mudam, para permitir trocas entre fichas.
  update public.members m set email = null
    from jsonb_array_elements(p -> 'members') x where x ->> 'id' = m.id and m.email is distinct from x ->> 'email';
  insert into public.members (id, user_id, title, name, email, sector, category, specialty, mecanografico, om_number, medical_school, student_number,
      curricular_year, role, vacation_quota, stay_start_date, stay_end_date, intern_year, intern_start_date, origin_service, training_notes,
      active, team_member, job_title, access_scopes)
    select r.id, (select u.id from auth.users u where u.id = r.user_id and not exists (select 1 from public.members o where o.user_id = u.id)),
      r.title, r.name, r.email, r.sector, r.category, r.specialty, r.mecanografico, r.om_number, r.medical_school, r.student_number,
      r.curricular_year, r.role, r.vacation_quota, r.stay_start_date, r.stay_end_date, r.intern_year, r.intern_start_date, r.origin_service, r.training_notes,
      r.active, r.team_member, r.job_title, coalesce(r.access_scopes, '{}')
    from jsonb_populate_recordset(null::public.members, p -> 'members') r
    on conflict (id) do update set title = excluded.title, name = excluded.name, email = excluded.email, sector = excluded.sector,
      category = excluded.category, specialty = excluded.specialty, mecanografico = excluded.mecanografico, om_number = excluded.om_number,
      medical_school = excluded.medical_school, student_number = excluded.student_number, curricular_year = excluded.curricular_year,
      role = excluded.role, vacation_quota = excluded.vacation_quota, stay_start_date = excluded.stay_start_date, stay_end_date = excluded.stay_end_date,
      intern_year = excluded.intern_year, intern_start_date = excluded.intern_start_date, origin_service = excluded.origin_service,
      training_notes = excluded.training_notes, active = excluded.active, team_member = excluded.team_member, job_title = excluded.job_title,
      access_scopes = excluded.access_scopes;
  update public.members m set tutor_id = t.id
    from jsonb_array_elements(p -> 'members') x left join public.members t on t.id = x ->> 'tutor_id'
    where x ->> 'id' = m.id and m.tutor_id is distinct from t.id;

  -- As cópias anteriores à versão 2.20.0 não têm colocações: nesse caso, mantém-se o histórico existente.
  if jsonb_array_length(coalesce(p -> 'assignments', '[]'::jsonb)) > 0 then
    delete from public.member_assignments where true;
    insert into public.member_assignments (id, member_id, sector_id, start_date, end_date, notes)
      select id, member_id, sector_id, start_date, end_date, notes from jsonb_populate_recordset(null::public.member_assignments, p -> 'assignments') r
      where exists (select 1 from public.members m where m.id = r.member_id);
  end if;
  -- As cópias anteriores à versão 2.22.0 não têm os dias de férias por ano: nesse caso, mantêm-se os existentes.
  if jsonb_typeof(p -> 'vacation_entitlements') = 'array' then
    delete from public.vacation_entitlements where true;
    insert into public.vacation_entitlements (id, member_id, year, days, carried, proposed_days, proposed_carried, proposed_note, proposed_at, decision_note, decided_at)
      select id, member_id, year, days, carried, proposed_days, proposed_carried, coalesce(proposed_note, ''), proposed_at, coalesce(decision_note, ''), decided_at
        from jsonb_populate_recordset(null::public.vacation_entitlements, p -> 'vacation_entitlements') r where exists (select 1 from public.members m where m.id = r.member_id);
  end if;
  -- As cópias anteriores à versão 2.23.0 não têm escalas: nesse caso, mantêm-se as existentes.
  if jsonb_typeof(p -> 'duty_shifts') = 'array' then
    delete from public.duty_shifts where true;
    delete from public.duty_swaps where true;
    delete from public.duty_teams where true;
    insert into public.duty_shifts (id, service, unit, shift_date, shift, slot, member_id, person_name, notes, unconfirmed)
      select id, service, case when service = 'interna' then coalesce(unit, 'UI-2') end, shift_date, shift, slot, member_id, coalesce(person_name, ''), coalesce(notes, ''), coalesce(unconfirmed, false)
        from jsonb_populate_recordset(null::public.duty_shifts, p -> 'duty_shifts') r where r.member_id is null or exists (select 1 from public.members m where m.id = r.member_id);
    insert into public.duty_swaps (id, service, unit, shift_date, shift, out_member_id, out_name, in_member_id, in_name, notes, created_at)
      select id, service, case when service = 'interna' then coalesce(unit, 'UI-2') end, shift_date, shift, out_member_id, coalesce(out_name, ''), (select m.id from public.members m where m.id = r.in_member_id), coalesce(in_name, ''),
          coalesce(notes, ''), coalesce(created_at, now())
        from jsonb_populate_recordset(null::public.duty_swaps, coalesce(p -> 'duty_swaps', '[]'::jsonb)) r where r.out_member_id is null or exists (select 1 from public.members m where m.id = r.out_member_id);
    insert into public.duty_teams (id, member_id, team, start_date, end_date)
      select id, member_id, team, start_date, end_date
        from jsonb_populate_recordset(null::public.duty_teams, coalesce(p -> 'duty_teams', '[]'::jsonb)) r where exists (select 1 from public.members m where m.id = r.member_id);
    -- As folhas ligadas (v2.28.0) não vão nas cópias: na próxima leitura, comparam-se com a escala reposta.
    update public.duty_links set snapshot = private.duty_snapshot(unit, month), checked_at = null where true;
    if jsonb_typeof(p -> 'duty_rotation' -> 'pairs') = 'array' then
      insert into public.duty_rotation (id, start_date, pairs) values (1, (p -> 'duty_rotation' ->> 'start_date')::date, p -> 'duty_rotation' -> 'pairs')
        on conflict (id) do update set start_date = excluded.start_date, pairs = excluded.pairs;
    end if;
  end if;
  insert into public.absences (id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at, change_result, created_at)
    select id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at, change_result, coalesce(created_at, now())
      from jsonb_populate_recordset(null::public.absences, p -> 'absences') r where exists (select 1 from public.members m where m.id = r.member_id);
  insert into public.intern_rotations (id, member_id, title, location, rotation_type, start_date, end_date, absence_id, notes)
    select id, member_id, title, location, rotation_type, start_date, end_date, (select a.id from public.absences a where a.id = r.absence_id), notes
      from jsonb_populate_recordset(null::public.intern_rotations, coalesce(p -> 'intern_rotations', '[]'::jsonb)) r where exists (select 1 from public.members m where m.id = r.member_id);
  insert into public.intern_evaluations (id, member_id, evaluation_type, residency_year, rotation_id, subject, evaluation_date, jury_member_1, jury_member_2, jury_member_3, score, notes)
    select id, member_id, evaluation_type, residency_year, (select o.id from public.intern_rotations o where o.id = r.rotation_id), subject, evaluation_date,
      jury_member_1, jury_member_2, jury_member_3, score, notes
      from jsonb_populate_recordset(null::public.intern_evaluations, coalesce(p -> 'intern_evaluations', '[]'::jsonb)) r where exists (select 1 from public.members m where m.id = r.member_id);
  insert into public.student_evaluations (id, member_id, subject, evaluation_date, jury_member_1, jury_member_2, jury_member_3, score, notes)
    select id, member_id, subject, evaluation_date, jury_member_1, jury_member_2, jury_member_3, score, notes
      from jsonb_populate_recordset(null::public.student_evaluations, coalesce(p -> 'student_evaluations', '[]'::jsonb)) r where exists (select 1 from public.members m where m.id = r.member_id);
  delete from public.coverage_rules where true;
  insert into public.coverage_rules (id, sector, category, min_present)
    select id, sector, category, min_present from jsonb_populate_recordset(null::public.coverage_rules, coalesce(p -> 'coverage_rules', '[]'::jsonb));
  if jsonb_typeof(p -> 'settings') = 'object' then
    update public.app_settings a set custom_holidays = coalesce(r.custom_holidays, a.custom_holidays),
        alert_only_working_days = coalesce(r.alert_only_working_days, a.alert_only_working_days),
        idle_logout_minutes = coalesce(r.idle_logout_minutes, a.idle_logout_minutes),
        email_notifications = coalesce(r.email_notifications, a.email_notifications),
        vacation_start_year = coalesce(r.vacation_start_year, a.vacation_start_year),
        duty_areas = coalesce(r.duty_areas, a.duty_areas),
        vacation_carry_limit = case when p -> 'settings' ? 'vacation_carry_limit' then r.vacation_carry_limit else a.vacation_carry_limit end
      from jsonb_populate_record(null::public.app_settings, p -> 'settings') r where a.id = 1;
  end if;

  perform set_config('gpmi.skip_audit', '', true), set_config('gpmi.restoring', '', true);
  v_result := jsonb_build_object('members', (select count(*) from public.members), 'removed', v_removed,
    'assignments', (select count(*) from public.member_assignments), 'absences', (select count(*) from public.absences),
    'rotations', (select count(*) from public.intern_rotations),
    'evaluations', (select count(*) from public.intern_evaluations) + (select count(*) from public.student_evaluations));
  insert into public.audit_logs (action, entity_type, summary)
  values ('repor', 'copia', format('Reposta a cópia de segurança de %s: %s pessoas, %s colocações, %s ausências; %s pessoas posteriores à cópia apagadas',
    coalesce(p ->> 'exported_at', 'data desconhecida'), v_result ->> 'members', v_result ->> 'assignments', v_result ->> 'absences', v_removed));
  return v_result;
end;
$$;
revoke execute on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

-- (d1) Estágios (v3.0.2). O estágio externo e a sua ausência «Estágio» gravam-se e apagam-se numa só operação: ou tudo ou nada.
--      Correm com as permissões de quem chama (RLS), que continuam a decidir quem pode alterar o quê.
create or replace function public.save_intern_rotation(p_rotation jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  r public.intern_rotations := jsonb_populate_record(null::public.intern_rotations, p_rotation);
  v_old public.intern_rotations;
  v_abs public.absences;
  v_notes text;
  v_absence_id text;
begin
  if r.id is null or r.member_id is null or r.start_date is null or r.end_date is null or trim(coalesce(r.title, '')) = '' then
    raise exception 'Faltam dados do estágio.';
  end if;
  r.rotation_type := coalesce(r.rotation_type, 'externo');
  select * into v_old from public.intern_rotations where id = r.id for update;
  if v_old.id is null and coalesce(r.revision, 0) > 0 then
    raise exception 'CONFLITO: Este registo foi entretanto apagado por outra pessoa. Feche esta janela e confirme a lista atualizada.' using errcode = 'P0001';
  end if;

  if r.rotation_type = 'externo' then
    v_notes := 'Estágio: ' || r.title || case when coalesce(r.location, '') <> '' then ' (' || r.location || ')' else '' end;
    if v_old.absence_id is not null then
      update public.absences a set member_id = r.member_id, start_date = r.start_date, end_date = r.end_date, period = 'full',
          reason = 'Estágio', status = 'aprovada', notes = v_notes, decision_note = '', decided_at = coalesce(a.decided_at, now()),
          change_type = null, change_start = null, change_end = null, change_period = null, change_note = null, change_at = null,
          cancelled_at = null, change_result = null
        where a.id = v_old.absence_id returning * into v_abs;
    else
      insert into public.absences (member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at)
        values (r.member_id, r.start_date, r.end_date, 'full', 'Estágio', 'aprovada', v_notes, '', now()) returning * into v_abs;
    end if;
    if v_abs.id is null then
      raise exception 'Sem permissão para alterar a ausência deste estágio. Nada foi gravado.' using errcode = '42501';
    end if;
    v_absence_id := v_abs.id;
  end if;

  if v_old.id is null then
    insert into public.intern_rotations (id, member_id, title, location, rotation_type, start_date, end_date, absence_id, notes)
      values (r.id, r.member_id, r.title, coalesce(r.location, ''), r.rotation_type, r.start_date, r.end_date, v_absence_id, coalesce(r.notes, ''))
      returning * into r;
  else
    update public.intern_rotations x set member_id = r.member_id, title = r.title, location = coalesce(r.location, ''), rotation_type = r.rotation_type,
        start_date = r.start_date, end_date = r.end_date, absence_id = v_absence_id, notes = coalesce(r.notes, ''), revision = coalesce(r.revision, 0)
      where x.id = r.id returning * into r;
    if v_absence_id is null and v_old.absence_id is not null then
      delete from public.absences where id = v_old.absence_id;
      if not found then
        raise exception 'Sem permissão para apagar a ausência deste estágio. Nada foi gravado.' using errcode = '42501';
      end if;
    end if;
  end if;
  return jsonb_build_object('rotation', to_jsonb(r), 'absence', case when v_abs.id is not null then to_jsonb(v_abs) end);
end;
$$;
revoke execute on function public.save_intern_rotation(jsonb) from public, anon;
grant execute on function public.save_intern_rotation(jsonb) to authenticated;

create or replace function public.delete_intern_rotation(p_id text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_absence_id text;
begin
  delete from public.intern_rotations where id = p_id returning absence_id into v_absence_id;
  if not found then
    raise exception 'O estágio não foi apagado (sem permissão ou já inexistente). Atualize a página e tente de novo.' using errcode = '42501';
  end if;
  if v_absence_id is not null then
    delete from public.absences where id = v_absence_id;
    if not found then
      raise exception 'Sem permissão para apagar a ausência deste estágio. Nada foi apagado.' using errcode = '42501';
    end if;
  end if;
end;
$$;
revoke execute on function public.delete_intern_rotation(text) from public, anon;
grant execute on function public.delete_intern_rotation(text) to authenticated;

-- (d) Férias e pedidos (v2.22.0)
-- A própria pessoa preenche os seus dias de férias de um ano, que ficam a aguardar validação. Sem valores, retira o que preencheu.
create or replace function public.propose_vacation_days(p_year integer, p_days numeric, p_carried numeric, p_note text)
returns public.vacation_entitlements language plpgsql security definer set search_path = '' as $$
declare
  v_me text := (select private.get_my_member_id());
  v_row public.vacation_entitlements;
begin
  if v_me is null then raise exception 'Sem acesso.' using errcode = '42501'; end if;
  insert into public.vacation_entitlements as v (member_id, year, proposed_days, proposed_carried, proposed_note, proposed_at)
  values (v_me, p_year, p_days, case when p_days is null then null else p_carried end, coalesce(left(trim(p_note), 500), ''),
          case when p_days is null then null else now() end)
  on conflict (member_id, year) do update set proposed_days = excluded.proposed_days, proposed_carried = excluded.proposed_carried,
    proposed_note = excluded.proposed_note, proposed_at = excluded.proposed_at,
    decision_note = case when excluded.proposed_days is null then v.decision_note else '' end
  returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function public.propose_vacation_days(integer, numeric, numeric, text) from public, anon;
grant execute on function public.propose_vacation_days(integer, numeric, numeric, text) to authenticated;

-- A própria pessoa pede para cancelar ou alterar uma ausência já aprovada. Sem tipo, retira o pedido.
create or replace function public.request_absence_change(p_absence text, p_type text, p_start date, p_end date, p_period text, p_note text)
returns public.absences language plpgsql security definer set search_path = '' as $$
declare v_row public.absences;
begin
  select * into v_row from public.absences
   where id = p_absence and member_id = (select private.get_my_member_id()) and status = 'aprovada' and reason <> 'Estágio' for update;
  if not found then
    raise exception 'Só pode pedir alterações às suas ausências já aprovadas.' using errcode = '42501';
  end if;
  if p_type = 'alterar' and (p_start is null or p_end is null or p_end < p_start) then
    raise exception 'O intervalo de datas é inválido.';
  end if;
  update public.absences set change_type = p_type, change_result = null,
      change_start = case when p_type = 'alterar' then p_start end,
      change_end = case when p_type = 'alterar' then p_end end,
      change_period = case when p_type = 'alterar' then coalesce(p_period, 'full') end,
      change_note = case when p_type is null then null else left(trim(coalesce(p_note, '')), 500) end,
      change_at = case when p_type is null then null else now() end
    where id = p_absence returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function public.request_absence_change(text, text, date, date, text, text) from public, anon;
grant execute on function public.request_absence_change(text, text, date, date, text, text) to authenticated;

-- (d2) Baixa durante as férias (v3.1.0): encurta ou divide as férias para lhes retirar os dias da baixa; se nada sobrar, ficam
--      canceladas. Tudo numa só operação e com as permissões de quem a pede (só quem pode alterar essas férias).
create or replace function public.correct_sick_vacation(p_vacation text, p_sick text)
returns void language plpgsql set search_path = '' as $$
declare v public.absences; b public.absences;
begin
  update public.absences set notes = notes where id = p_vacation returning * into v; -- confirma a permissão e bloqueia o registo
  select * into b from public.absences where id = p_sick;
  if v.id is null or b.id is null then
    raise exception 'Sem permissão para corrigir estas férias, ou o registo já não existe.' using errcode = 'P0001';
  end if;
  if v.member_id <> b.member_id or v.reason <> 'Férias' or b.reason <> 'Baixa/Atestado' or v.status <> 'aprovada' or b.status <> 'aprovada'
    or b.period <> 'full' or v.start_date > b.end_date or v.end_date < b.start_date then
    raise exception 'Estas férias já não precisam desta correção. Atualize a página.' using errcode = 'P0001';
  end if;
  perform set_config('gpmi.sick_fix', '1', true);
  if v.start_date < b.start_date then
    update public.absences set end_date = b.start_date - 1 where id = v.id;
    if v.end_date > b.end_date then
      insert into public.absences (member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at, created_at)
      values (v.member_id, b.end_date + 1, v.end_date, v.period, v.reason, v.status, v.notes, v.decision_note, v.decided_at, v.created_at);
    end if;
  elsif v.end_date > b.end_date then
    update public.absences set start_date = b.end_date + 1 where id = v.id;
  else
    update public.absences set status = 'rejeitada', cancelled_at = now(), decided_at = now(), change_type = null,
      decision_note = 'Canceladas: os dias foram substituídos por outra ausência.' where id = v.id;
  end if;
  perform set_config('gpmi.sick_fix', '', true);
end;
$$;
revoke execute on function public.correct_sick_vacation(text, text) from public, anon;
grant execute on function public.correct_sick_vacation(text, text) to authenticated;

-- (e) Escalas (v2.23.0)
-- Nome sem acentos, pontuação nem partículas, para comparar (igual a App.Duty.normalizeName).
create or replace function private.duty_key(p_name text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(string_agg(w, ' ' order by i), '')
    from regexp_split_to_table(regexp_replace(lower(regexp_replace(normalize(coalesce(p_name, ''), NFD), '[\u0300-\u036f]', '', 'g')), '[^a-z]+', ' ', 'g'), ' ') with ordinality t(w, i)
   where w <> '' and w not in ('de', 'da', 'do', 'das', 'dos', 'e', 'd', 'dr', 'dra', 'prof');
$$;
revoke execute on function private.duty_key(text) from public, anon, authenticated;

-- A escala de uma UI num mês, tal como está na app, no formato de «duty_links.snapshot».
create or replace function private.duty_snapshot(p_unit text, p_month date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('d', shift_date, 's', shift, 'n', slot, 'name', person_name, 'm', member_id)), '[]'::jsonb)
    from public.duty_shifts where service = 'interna' and unit = p_unit and shift_date >= p_month and shift_date < p_month + interval '1 month';
$$;
revoke execute on function private.duty_snapshot(text, date) from public, anon, authenticated;

-- Importa a escala de um mês de uma das três UI, substituindo a que existir nessa UI. Tudo ou nada; uma só entrada na auditoria.
-- Sem linhas, apaga a escala da UI nesse mês. As trocas registadas mantêm-se. Com «p_link», a escala passa a acompanhar essa
-- folha (v2.28.0); sem ela (ficheiro Excel ou escala apagada), deixa de acompanhar a anterior.
drop function if exists public.import_duty_month(date, jsonb);
drop function if exists public.import_duty_month(date, jsonb, text);
create or replace function public.import_duty_month(p_month date, p_rows jsonb, p_unit text default null, p_link text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_count integer;
  v_old integer;
  v_actor public.members;
begin
  if not coalesce((select private.manages_duty()), false) then
    raise exception 'Só os Administradores e os Coordenadores das áreas com escalas podem importar.' using errcode = '42501';
  end if;
  if p_unit is null or p_unit not in ('UI-1', 'UI-2', 'UI-3') then
    raise exception 'Falta indicar a UI (UI-1, UI-2 ou UI-3). Se a app não a pedir, atualize-a para a versão 2.27.0 ou posterior.';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'A escala não tem o formato esperado.'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) x where (x ->> 'shift_date')::date not between v_from and v_to) then
    raise exception 'A escala tem dias fora do mês indicado.';
  end if;
  perform set_config('gpmi.skip_audit', '1', true);
  delete from public.duty_shifts where service = 'interna' and unit = p_unit and shift_date between v_from and v_to;
  get diagnostics v_old = row_count;
  insert into public.duty_shifts (service, unit, shift_date, shift, slot, member_id, person_name)
    select 'interna', p_unit, shift_date, shift, slot, member_id, left(trim(coalesce(person_name, '')), 200)
      from jsonb_populate_recordset(null::public.duty_shifts, p_rows);
  get diagnostics v_count = row_count;
  perform set_config('gpmi.skip_audit', '', true);
  delete from public.duty_links where unit = p_unit and month = v_from;
  if p_link is not null and v_count > 0 then
    insert into public.duty_links (unit, month, url, snapshot, checked_at, read_at)
      values (p_unit, v_from, p_link, private.duty_snapshot(p_unit, v_from), now(), now());
  end if;
  select * into v_actor from public.members where user_id = auth.uid() limit 1;
  insert into public.audit_logs (actor_id, actor_name, actor_role, area, sector, action, entity_type, entity_id, summary)
  values (v_actor.id, coalesce(private.person_label(v_actor.id), 'Sistema'), coalesce(v_actor.role, ''), coalesce(private.sector_area(v_actor.sector), ''),
    coalesce(v_actor.sector, ''), case when v_count = 0 then 'eliminar' else 'importar' end, 'escala', p_unit || ' ' || to_char(v_from, 'YYYY-MM'),
    format('Escala da Urgência Interna %s de %s: %s turnos%s', p_unit, to_char(v_from, 'MM/YYYY'), v_count, case when v_old > 0 then format(' (substitui %s)', v_old) else '' end));
  return v_count;
end;
$$;
revoke execute on function public.import_duty_month(date, jsonb, text, text) from public, anon;
grant execute on function public.import_duty_month(date, jsonb, text, text) to authenticated;

-- (f) Atualização das escalas a partir das folhas do Google (v2.28.0). Lê-as a Edge Function «atualizar-escalas», quando alguém
--     abre a app: os utilizadores só pedem a leitura, nunca enviam o conteúdo.
-- Pode pedir a leitura quem tem o separador «Escalas».
create or replace function public.can_refresh_duty()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.is_admin()) or ((select private.get_my_role()) is not null and (select private.in_duty_area()))
    or (select private.get_my_role()) = 'coordenador', false);
$$;
revoke execute on function public.can_refresh_duty() from public, anon;
grant execute on function public.can_refresh_duty() to authenticated;

-- Folhas a ler agora, marcando-as como lidas para que vários utilizadores ao mesmo tempo não repitam a leitura.
-- Cada folha é lida, no máximo, de 5 em 5 minutos (a pedido, de 20 em 20 segundos), até uma semana depois do fim do mês.
create or replace function public.claim_duty_links(p_force boolean default false)
returns table (id text, unit text, month date, url text) language sql security definer set search_path = '' as $$
  update public.duty_links l set checked_at = now()
   where l.month + interval '1 month 7 days' > now()
     and (l.checked_at is null or l.checked_at < now() - case when p_force then interval '20 seconds' else interval '5 minutes' end)
  returning l.id, l.unit, l.month, l.url;
$$;
revoke execute on function public.claim_duty_links(boolean) from public, anon, authenticated;
grant execute on function public.claim_duty_links(boolean) to service_role;

-- Aplica à escala o que mudou na folha desde a última leitura; devolve o número de turnos alterados (-1 se a leitura não serviu).
-- p_rows: [{ shift_date, shift, slot, person_name }]. Com «p_error», só regista porque falhou a leitura.
create or replace function public.apply_duty_sheet(p_link text, p_rows jsonb, p_error text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  l public.duty_links;
  c record;
  v_cur public.duty_shifts;
  v_member text;
  v_known boolean;
  v_new integer := 0;
  v_old integer;
  v_count integer := 0;
  v_overrode boolean;
begin
  select * into l from public.duty_links where id = p_link for update;
  if not found then return 0; end if;
  v_old := jsonb_array_length(l.snapshot);
  if coalesce(p_error, '') = '' then
    if jsonb_typeof(p_rows) is distinct from 'array' then p_error := 'A folha não tem o formato esperado.';
    else
      v_new := jsonb_array_length(p_rows);
      if v_new = 0 then p_error := 'A folha não tem ninguém escalado.';
      elsif exists (select 1 from jsonb_array_elements(p_rows) x where date_trunc('month', (x ->> 'shift_date')::date)::date <> l.month) then
        p_error := 'A folha é agora de outro mês.';
      elsif v_new < v_old * 0.7 then
        p_error := format('A folha tem agora só %s turnos (tinha %s). Se estiver certa, volte a importá-la.', v_new, v_old);
      end if;
    end if;
  end if;
  if coalesce(p_error, '') <> '' then
    update public.duty_links set error = left(p_error, 300) where id = l.id;
    return -1;
  end if;

  perform set_config('gpmi.skip_audit', '1', true);
  for c in
    with o as (select (x ->> 'd')::date as d, x ->> 's' as s, (x ->> 'n')::integer as n, x ->> 'name' as name, x ->> 'm' as m from jsonb_array_elements(l.snapshot) x),
         w as (select distinct on (1, 2, 3) (x ->> 'shift_date')::date as d, x ->> 'shift' as s, (x ->> 'slot')::integer as n,
                      left(trim(x ->> 'person_name'), 200) as name from jsonb_array_elements(p_rows) x where private.duty_key(x ->> 'person_name') <> '')
    select d, s, n, coalesce(o.name, '') as old_name, o.m as old_member, coalesce(w.name, '') as new_name
      from o full join w using (d, s, n)
     where private.duty_key(o.name) <> private.duty_key(w.name)
     order by d, s, n
  loop
    select * into v_cur from public.duty_shifts where service = 'interna' and unit = l.unit and shift_date = c.d and shift = c.s and slot = c.n;
    v_member := null;
    v_known := true;
    if c.new_name <> '' then
      -- Quem é: primeiro, a correspondência já usada para este nome; depois, uma única ficha com o mesmo nome.
      select x.member_id into v_member from public.duty_shifts x join public.members m on m.id = x.member_id and m.active
        where x.person_name <> '' and private.duty_key(x.person_name) = private.duty_key(c.new_name) order by x.shift_date desc limit 1;
      if v_member is null then
        select x ->> 'm' into v_member from public.duty_links k cross join lateral jsonb_array_elements(k.snapshot) x
          join public.members m on m.id = x ->> 'm' and m.active where private.duty_key(x ->> 'name') = private.duty_key(c.new_name) limit 1;
      end if;
      if v_member is null then
        v_known := exists (select 1 from public.duty_shifts x where x.member_id is null and not x.unconfirmed and private.duty_key(x.person_name) = private.duty_key(c.new_name));
        if not v_known then
          select min(m.id) into v_member from public.members m
            where m.active and m.team_member and m.category <> 'Aluno' and private.duty_key(m.name) = private.duty_key(c.new_name) having count(*) = 1;
          v_known := v_member is not null;
        end if;
      end if;
      -- A app já tem esta pessoa neste lugar (por exemplo, corrigida primeiro na app e só depois na folha).
      continue when v_cur.id is not null and (v_cur.member_id = v_member or (v_cur.member_id is null and v_member is null and private.duty_key(v_cur.person_name) = private.duty_key(c.new_name)));
    else
      continue when v_cur.id is null;
    end if;
    v_overrode := case when v_cur.id is null then c.old_name <> ''
      else not coalesce(v_cur.member_id = c.old_member, false) and private.duty_key(v_cur.person_name) <> private.duty_key(c.old_name) end;
    if c.new_name = '' then
      delete from public.duty_shifts where id = v_cur.id;
    elsif v_cur.id is null then
      insert into public.duty_shifts (service, unit, shift_date, shift, slot, member_id, person_name, unconfirmed)
        values ('interna', l.unit, c.d, c.s, c.n, v_member, c.new_name, not v_known);
    else
      update public.duty_shifts set member_id = v_member, person_name = c.new_name, unconfirmed = not v_known where id = v_cur.id;
    end if;
    v_count := v_count + 1;
    if v_old > 0 then
      insert into public.duty_sheet_changes (unit, shift_date, shift, slot, out_member_id, out_name, in_member_id, in_name, overrode)
        values (l.unit, c.d, c.s, c.n, v_cur.member_id, coalesce(v_cur.person_name, ''), v_member, c.new_name, v_overrode);
    end if;
  end loop;
  perform set_config('gpmi.skip_audit', '', true);

  update public.duty_links set error = '', read_at = now(), snapshot = (
      select jsonb_agg(jsonb_build_object('d', x ->> 'shift_date', 's', x ->> 'shift', 'n', (x ->> 'slot')::integer, 'name', x ->> 'person_name', 'm',
               (select e.member_id from public.duty_shifts e where e.service = 'interna' and e.unit = l.unit and e.shift_date = (x ->> 'shift_date')::date and e.shift = x ->> 'shift'
                   and e.slot = (x ->> 'slot')::integer and private.duty_key(e.person_name) = private.duty_key(x ->> 'person_name'))))
        from jsonb_array_elements(p_rows) x)
    where id = l.id;
  if v_count > 0 then
    delete from public.duty_sheet_changes where shift_date < current_date - 120;
    perform set_config('gpmi.sheet_audit', '1', true);
    insert into public.audit_logs (actor_name, actor_role, area, sector, action, entity_type, entity_id, summary)
      values ('Folha do Google', '', '', '', 'importar', 'escala', l.unit || ' ' || to_char(l.month, 'YYYY-MM'),
        format('Escala da Urgência Interna %s de %s atualizada a partir da folha: %s', l.unit, to_char(l.month, 'MM/YYYY'), case when v_count = 1 then '1 turno alterado' else v_count || ' turnos alterados' end));
    perform set_config('gpmi.sheet_audit', '', true);
  end if;
  return v_count;
end;
$$;
revoke execute on function public.apply_duty_sheet(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.apply_duty_sheet(text, jsonb, text) to service_role;

-- Confirma quem é um nome vindo de uma folha, em todos os turnos em que aparece; sem «p_member», é alguém de fora do Serviço.
create or replace function public.confirm_duty_name(p_name text, p_member text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_key text := private.duty_key(p_name);
  v_count integer;
  v_actor public.members;
begin
  if not coalesce((select private.manages_duty()), false) then
    raise exception 'Só os Administradores e os Coordenadores das áreas com escalas podem confirmar nomes.' using errcode = '42501';
  end if;
  if v_key = '' then raise exception 'Falta o nome.'; end if;
  if p_member is not null and not exists (select 1 from public.members where id = p_member and active) then raise exception 'Pessoa não encontrada.'; end if;
  perform set_config('gpmi.skip_audit', '1', true);
  update public.duty_shifts set member_id = p_member, unconfirmed = false where unconfirmed and member_id is null and private.duty_key(person_name) = v_key;
  get diagnostics v_count = row_count;
  perform set_config('gpmi.skip_audit', '', true);
  update public.duty_sheet_changes set in_member_id = p_member where in_member_id is null and private.duty_key(in_name) = v_key;
  if v_count > 0 then
    select * into v_actor from public.members where user_id = auth.uid() limit 1;
    insert into public.audit_logs (actor_id, actor_name, actor_role, area, sector, action, entity_type, entity_id, summary)
      values (v_actor.id, coalesce(private.person_label(v_actor.id), 'Sistema'), coalesce(v_actor.role, ''), coalesce(private.sector_area(v_actor.sector), ''), coalesce(v_actor.sector, ''),
        'editar', 'escala', v_key, format('Nome da escala confirmado: «%s» é %s (%s turnos)', left(p_name, 200), coalesce(private.person_label(p_member), 'uma pessoa de fora do Serviço'), v_count));
  end if;
  return v_count;
end;
$$;
revoke execute on function public.confirm_duty_name(text, text) from public, anon;
grant execute on function public.confirm_duty_name(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 10. Realtime
-- ---------------------------------------------------------------------
-- (v3.1.0) Sinais de alteração. Membros Clássicos, Membros Plus e Consulta não lêem as linhas dos colegas nas tabelas, pelo que o
-- Realtime não os avisava quando elas mudavam. Recebem só isto: que tabela mudou e quando, sem dados de ninguém; a app
-- volta então a pedir o que cada um pode ver. As linhas com mais de um dia são apagadas.
create table if not exists public.change_signals (
  id bigint generated always as identity primary key,
  table_name text not null,
  changed_at timestamptz not null default now()
);
alter table public.change_signals enable row level security;
revoke all on public.change_signals from anon, authenticated;
grant select on public.change_signals to authenticated;
drop policy if exists change_signals_select on public.change_signals;
create policy change_signals_select on public.change_signals for select to authenticated
  using ((select private.get_my_role()) is not null);

create or replace function private.signal_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from changed) then
    insert into public.change_signals (table_name) values (tg_table_name);
    delete from public.change_signals where id in (
      select id from public.change_signals where changed_at < now() - interval '1 day' for update skip locked);
  end if;
  return null;
end;
$$;
revoke execute on function private.signal_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['absences', 'members', 'member_assignments', 'vacation_entitlements', 'duty_shifts', 'duty_swaps', 'duty_teams'] loop
    execute format('drop trigger if exists signal_insert on public.%1$I; drop trigger if exists signal_update on public.%1$I; drop trigger if exists signal_delete on public.%1$I;', t);
    execute format('create trigger signal_insert after insert on public.%I referencing new table as changed for each statement execute function private.signal_change()', t);
    execute format('create trigger signal_update after update on public.%I referencing new table as changed for each statement execute function private.signal_change()', t);
    execute format('create trigger signal_delete after delete on public.%I referencing old table as changed for each statement execute function private.signal_change()', t);
  end loop;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations', 'vacation_entitlements',
                           'duty_shifts', 'duty_swaps', 'duty_teams', 'audit_logs', 'change_signals'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
