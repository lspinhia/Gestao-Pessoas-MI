-- Gestão de Pessoas MI 3.1.0: decisões sobre a auditoria (perfis, escalas, baixas durante as férias e atualização em tempo real).
-- Executar uma vez no SQL Editor do Supabase, antes de publicar a versão 3.1.0. Pode ser repetido sem efeitos adversos.
-- No fim, a coluna «atualizacao_deve_ser_true» tem de mostrar «true».
begin;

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

drop policy if exists absences_select on public.absences;
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.get_my_role()) = 'gestor_sector' and (select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
  );

drop policy if exists vacation_select on public.vacation_entitlements;
create policy vacation_select on public.vacation_entitlements for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.get_my_role()) = 'gestor_sector' and (select private.i_am_dir()) and private.member_in_dir(member_id, make_date(year, 1, 1), make_date(year, 12, 31)))
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
  );

drop policy if exists duty_links_select on public.duty_links;
create policy duty_links_select on public.duty_links for select to authenticated
  using ((select private.manages_duty()) or (select private.get_my_role()) = 'coordenador');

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
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'change_signals') then
    alter publication supabase_realtime add table public.change_signals;
  end if;
end
$$;

commit;

notify pgrst, 'reload schema';

select 'Atualização 3.1.0 aplicada' as resultado,
       to_regprocedure('public.correct_sick_vacation(text,text)') is not null
         and to_regprocedure('private.night_workers(date,date)') is not null
         and (select count(*) = 21 from pg_trigger where tgname in ('signal_insert', 'signal_update', 'signal_delete'))
         and exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'change_signals') as atualizacao_deve_ser_true;
