-- Gestão de Pessoas MI — migração 2.23.0 (correr no SQL Editor do Supabase, depois da 2.22.0 e antes de publicar a app).
-- Escalas de urgência (piloto na Área C): escala da Urgência Interna importada do Excel, equipas da Urgência Externa,
-- turnos extra e trocas. Não altera nem apaga nenhum registo existente. Pode ser executada mais do que uma vez sem problemas.
-- A rotação das equipas não consta deste ficheiro, que é público: vai no ficheiro entregue à parte.

begin;

-- v2.23.0: resultado do último pedido sobre a ausência aprovada, para o mostrar (e enviar) a quem o fez.
alter table public.absences add column if not exists change_result text
  check (change_result in ('cancelar_aceite', 'cancelar_recusado', 'alterar_aceite', 'alterar_recusado'));

alter table public.absence_notifications drop constraint if exists absence_notifications_event_check;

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
create unique index if not exists duty_shifts_slot_idx on public.duty_shifts (shift_date, shift, slot) where service = 'interna';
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

-- Rotação fixa: «pairs» é a lista de [equipa de dia, equipa de noite], um par por dia a partir de start_date, em ciclo.
create table if not exists public.duty_rotation (
  id integer primary key default 1 check (id = 1),
  start_date date not null,
  pairs jsonb not null check (jsonb_typeof(pairs) = 'array' and jsonb_array_length(pairs) > 0)
);

alter table public.app_settings add column if not exists duty_areas text[] not null default '{C}'; -- áreas com escalas na app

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

alter table public.duty_shifts enable row level security;
alter table public.duty_swaps enable row level security;
alter table public.duty_teams enable row level security;
alter table public.duty_rotation enable row level security;
revoke all on public.duty_shifts, public.duty_swaps, public.duty_teams, public.duty_rotation from anon, authenticated;
grant select, insert, update, delete on public.duty_shifts, public.duty_swaps, public.duty_teams, public.duty_rotation to authenticated;
drop policy if exists duty_shifts_select on public.duty_shifts;
drop policy if exists duty_shifts_write on public.duty_shifts;
drop policy if exists duty_swaps_select on public.duty_swaps;
drop policy if exists duty_swaps_write on public.duty_swaps;
drop policy if exists duty_teams_select on public.duty_teams;
drop policy if exists duty_teams_write on public.duty_teams;
drop policy if exists duty_rotation_select on public.duty_rotation;
drop policy if exists duty_rotation_write on public.duty_rotation;
-- ESCALAS (v2.23.0). A escala da Urgência Interna só entra por public.import_duty_month(), que substitui o mês inteiro.
create policy duty_shifts_select on public.duty_shifts for select to authenticated
  using ((select private.sees_duty()) or member_id = (select private.get_my_member_id())
    or ((select private.get_my_role()) = 'consulta' and private.same_sector_member(member_id)));
create policy duty_shifts_write on public.duty_shifts for all to authenticated
  using (service = 'externa' and (select private.manages_duty()))
  with check (service = 'externa' and (select private.manages_duty()));
create policy duty_swaps_select on public.duty_swaps for select to authenticated
  using ((select private.sees_duty()) or (select private.get_my_member_id()) in (out_member_id, in_member_id)
    or ((select private.get_my_role()) = 'consulta' and (private.same_sector_member(out_member_id) or private.same_sector_member(in_member_id))));
create policy duty_swaps_write on public.duty_swaps for all to authenticated
  using ((select private.manages_duty())) with check ((select private.manages_duty()));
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

-- Funções existentes, alargadas às escalas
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
    "duty_shifts": {"service": "Urgência", "shift_date": "Data", "shift": "Turno", "member_id": "Pessoa", "notes": "Notas"},
    "duty_swaps": {"service": "Urgência", "shift_date": "Data", "shift": "Turno", "out_member_id": "Sai", "out_name": "Sai (nome)",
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
      v_what := 'Turno extra de ' || coalesce(v_person, v_row ->> 'person_name') || ': Urgência ' || initcap(v_row ->> 'service') || ', ' ||
        to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') || ' (' || (v_row ->> 'shift') || ')';
    when 'duty_swaps' then
      v_entity := 'troca';
      v_what := 'Troca na Urgência ' || initcap(v_row ->> 'service') || ', ' || to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') ||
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
    insert into public.duty_shifts (id, service, shift_date, shift, slot, member_id, person_name, notes)
      select id, service, shift_date, shift, slot, member_id, coalesce(person_name, ''), coalesce(notes, '')
        from jsonb_populate_recordset(null::public.duty_shifts, p -> 'duty_shifts') r where r.member_id is null or exists (select 1 from public.members m where m.id = r.member_id);
    insert into public.duty_swaps (id, service, shift_date, shift, out_member_id, out_name, in_member_id, in_name, notes, created_at)
      select id, service, shift_date, shift, out_member_id, coalesce(out_name, ''), (select m.id from public.members m where m.id = r.in_member_id), coalesce(in_name, ''),
          coalesce(notes, ''), coalesce(created_at, now())
        from jsonb_populate_recordset(null::public.duty_swaps, coalesce(p -> 'duty_swaps', '[]'::jsonb)) r where r.out_member_id is null or exists (select 1 from public.members m where m.id = r.out_member_id);
    insert into public.duty_teams (id, member_id, team, start_date, end_date)
      select id, member_id, team, start_date, end_date
        from jsonb_populate_recordset(null::public.duty_teams, coalesce(p -> 'duty_teams', '[]'::jsonb)) r where exists (select 1 from public.members m where m.id = r.member_id);
    if jsonb_typeof(p -> 'duty_rotation' -> 'pairs') = 'array' then
      insert into public.duty_rotation (id, start_date, pairs) values (1, (p -> 'duty_rotation' ->> 'start_date')::date, p -> 'duty_rotation' -> 'pairs')
        on conflict (id) do update set start_date = excluded.start_date, pairs = excluded.pairs;
    end if;
  end if;
  insert into public.absences (id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at, change_result)
    select id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at, change_result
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
      'note', v.proposed_note, 'decisionNote', v.decision_note);
  end if;
  return jsonb_build_object(
    'to', v_to,
    'member', m.name,
    'sector', m.sector,
    'reason', a.reason,
    'start', a.start_date,
    'end', a.end_date,
    'period', a.period,
    'status', a.status,
    'decisionNote', coalesce(a.decision_note, ''),
    'changeType', a.change_type, 'changeStart', a.change_start, 'changeEnd', a.change_end, 'changePeriod', a.change_period,
    'note', coalesce(a.change_note, ''), 'changeResult', a.change_result
  );
end;
$$;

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

drop trigger if exists zz_track_revision on public.duty_shifts;
create trigger zz_track_revision before insert or update on public.duty_shifts for each row execute function private.track_revision();
drop trigger if exists zz_write_audit on public.duty_shifts;
create trigger zz_write_audit after insert or update or delete on public.duty_shifts for each row execute function private.write_audit();
drop trigger if exists zz_track_revision on public.duty_swaps;
create trigger zz_track_revision before insert or update on public.duty_swaps for each row execute function private.track_revision();
drop trigger if exists zz_write_audit on public.duty_swaps;
create trigger zz_write_audit after insert or update or delete on public.duty_swaps for each row execute function private.write_audit();
drop trigger if exists zz_track_revision on public.duty_teams;
create trigger zz_track_revision before insert or update on public.duty_teams for each row execute function private.track_revision();
drop trigger if exists zz_write_audit on public.duty_teams;
create trigger zz_write_audit after insert or update or delete on public.duty_teams for each row execute function private.write_audit();

-- (e) Escalas (v2.23.0)
-- Importa a escala da Urgência Interna de um mês, substituindo a que existir. Tudo ou nada; uma só entrada na auditoria.
-- Sem linhas, apaga a escala do mês. As trocas registadas mantêm-se.
create or replace function public.import_duty_month(p_month date, p_rows jsonb)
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
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'A escala não tem o formato esperado.'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) x where (x ->> 'shift_date')::date not between v_from and v_to) then
    raise exception 'A escala tem dias fora do mês indicado.';
  end if;
  perform set_config('gpmi.skip_audit', '1', true);
  delete from public.duty_shifts where service = 'interna' and shift_date between v_from and v_to;
  get diagnostics v_old = row_count;
  insert into public.duty_shifts (service, shift_date, shift, slot, member_id, person_name)
    select 'interna', shift_date, shift, slot, member_id, left(trim(coalesce(person_name, '')), 200)
      from jsonb_populate_recordset(null::public.duty_shifts, p_rows);
  get diagnostics v_count = row_count;
  perform set_config('gpmi.skip_audit', '', true);
  select * into v_actor from public.members where user_id = auth.uid() limit 1;
  insert into public.audit_logs (actor_id, actor_name, actor_role, area, sector, action, entity_type, entity_id, summary)
  values (v_actor.id, coalesce(private.person_label(v_actor.id), 'Sistema'), coalesce(v_actor.role, ''), coalesce(private.sector_area(v_actor.sector), ''),
    coalesce(v_actor.sector, ''), case when v_count = 0 then 'eliminar' else 'importar' end, 'escala', to_char(v_from, 'YYYY-MM'),
    format('Escala da Urgência Interna de %s: %s turnos%s', to_char(v_from, 'MM/YYYY'), v_count, case when v_old > 0 then format(' (substitui %s)', v_old) else '' end));
  return v_count;
end;
$$;
revoke execute on function public.import_duty_month(date, jsonb) from public, anon;
grant execute on function public.import_duty_month(date, jsonb) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['duty_shifts', 'duty_swaps', 'duty_teams', 'duty_rotation'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

commit;

select 'Atualização 2.23.0 aplicada' as resultado,
       (select count(*) from pg_trigger where tgname in ('zz_track_revision', 'zz_write_audit')) as gatilhos_deve_ser_28;
