-- =====================================================================
-- Gestão de Pessoas MI · Atualização 3.0.2
-- Só correções: estágio externo e respetiva ausência gravados numa só operação; o Coordenador grava a sua própria ficha;
-- regras de gravação de estágios e avaliações revistas; a reposição de uma cópia conserva a data de registo das ausências.
-- Correr uma vez no SQL Editor do Supabase, ANTES de publicar a versão 3.0.2. A versão 3.0.1 continua a funcionar.
-- Pode ser corrido mais do que uma vez sem prejuízo. Não altera nenhum registo.
-- =====================================================================
begin;

-- 1. Fichas: o Coordenador pode gravar a sua própria ficha.
drop policy if exists members_insert on public.members;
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

-- 2. Estágios e avaliações: quem pode gravar.
do $$
declare t text;
begin
  foreach t in array array['intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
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

-- 3. Estágio externo e ausência «Estágio» numa só operação.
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


-- 4. Reposição de cópias de segurança: conserva a data de registo das ausências.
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

commit;

notify pgrst, 'reload schema';

-- A última coluna indica os estágios externos que hoje não têm ausência associada: abra cada um na app e carregue em «Guardar Estágio».
select 'Atualização 3.0.2 aplicada' as resultado,
       (select count(*) = 2 from pg_proc where oid in (to_regprocedure('public.save_intern_rotation(jsonb)'), to_regprocedure('public.delete_intern_rotation(text)')))
         and (select prosrc like '%coalesce(created_at, now())%from jsonb_populate_recordset(null::public.absences%' from pg_proc where oid = 'public.restore_backup(jsonb)'::regprocedure)
         and (select count(*) = 3 from pg_policies where schemaname = 'public' and policyname in ('intern_rotations_write', 'intern_evaluations_write', 'student_evaluations_write')
               and with_check like '%<>%<>%') as correcoes_deve_ser_true,
       coalesce((select string_agg(private.person_label(r.member_id) || ': ' || r.title || ' (' || to_char(r.start_date, 'DD/MM/YYYY') || ' a ' || to_char(r.end_date, 'DD/MM/YYYY') || ')', '; ' order by r.start_date)
          from public.intern_rotations r where r.rotation_type = 'externo' and r.absence_id is null), 'nenhum') as estagios_externos_sem_ausencia;
