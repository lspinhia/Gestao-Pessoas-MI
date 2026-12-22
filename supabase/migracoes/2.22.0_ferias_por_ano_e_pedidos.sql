-- Gestão de Pessoas MI — migração 2.22.0 (correr no SQL Editor do Supabase, depois da 2.21.0 e antes de publicar a app).
-- 1. Dias de férias por ano, preenchidos pela própria pessoa e validados por um Administrador ou pelo Coordenador da área.
-- 2. Dias por gozar que passam para o ano seguinte, sem data-limite (pode definir-se uma nas Definições).
-- 3. Pedidos para cancelar ou alterar uma ausência já aprovada.
-- Não altera nem apaga nenhum registo existente. Pode ser executada mais do que uma vez sem problemas.

begin;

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

alter table public.vacation_entitlements enable row level security;
revoke all on public.vacation_entitlements from anon, authenticated;
grant select, insert, update, delete on public.vacation_entitlements to authenticated;
drop policy if exists vacation_select on public.vacation_entitlements;
drop policy if exists vacation_write on public.vacation_entitlements;
-- DIAS DE FÉRIAS POR ANO (v2.22.0): consulta quem consulta as ausências; altera e valida quem gere a pessoa nesse ano
-- (Administradores e o Coordenador da área). A própria pessoa preenche os seus através de public.propose_vacation_days().
create policy vacation_select on public.vacation_entitlements for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, make_date(year, 1, 1), make_date(year, 12, 31)))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id))
  );
create policy vacation_write on public.vacation_entitlements for all to authenticated
  using ((select private.is_admin()) or private.coord_manages(member_id, make_date(year, 1, 1), make_date(year, 12, 31)))
  with check ((select private.is_admin()) or private.coord_manages(member_id, make_date(year, 1, 1), make_date(year, 12, 31)));

-- Funções existentes, alargadas às férias e aos pedidos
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
    "coverage_rules": {"category": "Categoria", "min_present": "Mínimo de presenças"},
    "app_settings": {"custom_holidays": "Feriados", "alert_only_working_days": "Alertas só em dias úteis",
      "idle_logout_minutes": "Minutos até terminar a sessão", "email_notifications": "Notificações por e-mail", "vacation_start_year": "Primeiro ano com férias transitadas",
      "vacation_carry_limit": "Data-limite das férias transitadas"},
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
  if p_key = 'tutor_id' then return coalesce(private.person_label(v), '(ficha apagada)'); end if;
  if jsonb_typeof(p_val) = 'boolean' then return case when v = 'true' then 'Sim' else 'Não' end; end if;
  if p_key = 'invited_at' then return to_char(v::timestamptz at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI'); end if;
  if p_key like '%\_date' or p_key in ('change_start', 'change_end') then return to_char(v::date, 'DD/MM/YYYY'); end if;
  if p_key = 'custom_holidays' then
    return coalesce((select string_agg(coalesce(h ->> 'name', '?') || ' (' || coalesce(h ->> 'date', h ->> 'monthDay', '?') || ')', ', ')
                       from jsonb_array_elements(p_val) h), '—');
  end if;
  if p_key = 'access_scopes' then return (select string_agg(x, ', ') from jsonb_array_elements_text(p_val) x); end if;
  return left(coalesce(case p_key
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
  v_member text := case when tg_table_name = 'members' then v_row ->> 'id' else v_row ->> 'member_id' end;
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
    public.intern_rotations, public.intern_evaluations, public.student_evaluations, public.vacation_entitlements in share row exclusive mode;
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
  insert into public.absences (id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at)
    select id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at,
      change_type, change_start, change_end, change_period, change_note, change_at, cancelled_at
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

drop trigger if exists zz_track_revision on public.vacation_entitlements;
create trigger zz_track_revision before insert or update on public.vacation_entitlements for each row execute function private.track_revision();
drop trigger if exists zz_write_audit on public.vacation_entitlements;
create trigger zz_write_audit after insert or update or delete on public.vacation_entitlements for each row execute function private.write_audit();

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
  update public.absences set change_type = p_type,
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

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vacation_entitlements') then
    alter publication supabase_realtime add table public.vacation_entitlements;
  end if;
end
$$;

commit;

select 'Atualização 2.22.0 aplicada' as resultado,
       (select count(*) from pg_trigger where tgname in ('zz_track_revision', 'zz_write_audit')) as gatilhos_deve_ser_22;
