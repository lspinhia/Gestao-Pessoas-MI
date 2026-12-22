-- Gestão de Pessoas MI — migração 2.21.0 (correr no SQL Editor do Supabase, depois da 2.20.0 e antes de publicar a app).
-- 1. Edição simultânea: se outra pessoa gravou entretanto o mesmo registo, a gravação é recusada, com aviso.
-- 2. Auditoria automática: a base de dados regista cada alteração, com o valor anterior e o novo.
-- 3. Reposição de uma cópia de segurança completa, só por Administradores.
-- 4. Verificação em dois passos (facultativa) exigida pela base de dados a quem a activar.
-- Não altera nem apaga nenhum registo existente. Pode ser executada mais do que uma vez sem problemas.

begin;

-- ---------------------------------------------------------------------
-- 9. Edição simultânea, auditoria automática e reposição de cópias (v2.21.0)
-- ---------------------------------------------------------------------
-- (a) Número de revisão de cada registo. A app envia a revisão que o utilizador tinha à frente; se entretanto outra
--     pessoa gravou, a base de dados recusa em vez de apagar em silêncio a alteração anterior.
do $$
declare t text;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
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
      "decision_note": "Nota da decisão"},
    "coverage_rules": {"category": "Categoria", "min_present": "Mínimo de presenças"},
    "app_settings": {"custom_holidays": "Feriados", "alert_only_working_days": "Alertas só em dias úteis",
      "idle_logout_minutes": "Minutos até terminar a sessão", "email_notifications": "Notificações por e-mail"},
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
  if p_key = 'tutor_id' then return coalesce(private.person_label(v), '(ficha apagada)'); end if;
  if jsonb_typeof(p_val) = 'boolean' then return case when v = 'true' then 'Sim' else 'Não' end; end if;
  if p_key = 'invited_at' then return to_char(v::timestamptz at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI'); end if;
  if p_key like '%\_date' then return to_char(v::date, 'DD/MM/YYYY'); end if;
  if p_key = 'custom_holidays' then
    return coalesce((select string_agg(coalesce(h ->> 'name', '?') || ' (' || coalesce(h ->> 'date', h ->> 'monthDay', '?') || ')', ', ')
                       from jsonb_array_elements(p_val) h), '—');
  end if;
  if p_key = 'access_scopes' then return (select string_agg(x, ', ') from jsonb_array_elements_text(p_val) x); end if;
  return left(coalesce(case p_key
    when 'period' then ('{"full": "Dia completo", "morning": "Manhã", "afternoon": "Tarde"}'::jsonb) ->> v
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
      v_what := 'Ausência de ' || v_person || ': ' || (v_row ->> 'reason') || v_dates ||
        case when tg_op = 'UPDATE' then '' else ', ' || (v_row ->> 'status') end;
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
                           'intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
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
    public.intern_rotations, public.intern_evaluations, public.student_evaluations in share row exclusive mode;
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
  insert into public.absences (id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at)
    select id, member_id, start_date, end_date, period, reason, status, notes, decision_note, decided_at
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
        email_notifications = coalesce(r.email_notifications, a.email_notifications)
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

-- Funções existentes, ajustadas à auditoria automática e à reposição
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

create or replace function private.stamp_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_m public.members;
  v_title text;
  v_name text;
  v_area text;
begin
  -- Entradas criadas pela auditoria automática (private.write_audit): já vêm completas (v2.21.0).
  if pg_trigger_depth() > 1 then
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
   limit 1;
  if found then
    raise exception 'Já existe uma ausência desta pessoa nestas datas (de % a %). Altere as datas ou corrija primeiro o registo existente.',
      to_char(v.start_date, 'DD/MM/YYYY'), to_char(v.end_date, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Verificação em dois passos, exigida pela base de dados a quem a activar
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

create or replace function private.get_my_area()
returns text language sql stable security definer set search_path = '' as $$
  select s.area_id from public.members m join public.sectors s on s.id = m.sector
  where m.user_id = (select auth.uid()) and m.active = true and m.role <> 'sem_acesso' and (select private.session_ok()) limit 1;
$$;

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

-- Ensaio: se a base de dados não puder consultar os dispositivos registados, a migração pára aqui e nada muda.
select private.session_ok();

-- A app deixa de escrever no registo de auditoria.
revoke insert on public.audit_logs from authenticated;
drop policy if exists audit_logs_insert on public.audit_logs;

commit;

select 'Actualização 2.21.0 aplicada' as resultado,
       (select count(*) from pg_trigger where tgname in ('zz_track_revision', 'zz_write_audit')) as gatilhos_criados_deve_ser_20;
