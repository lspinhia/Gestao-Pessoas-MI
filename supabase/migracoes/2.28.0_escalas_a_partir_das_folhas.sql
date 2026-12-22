-- Gestão de Pessoas MI — migração 2.28.0: escalas atualizadas a partir das folhas do Google
-- Correr no SQL Editor do Supabase, depois da 2.27.0 e antes de publicar a versão 2.28.0. Pode correr-se mais do que uma vez.
-- As ligações guardam-se nas próximas importações: as escalas já importadas por ligação têm de ser importadas mais uma vez.
begin;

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

alter table public.duty_links enable row level security;
alter table public.duty_sheet_changes enable row level security;
revoke all on public.duty_links, public.duty_sheet_changes from anon, authenticated;
grant select on public.duty_links, public.duty_sheet_changes to authenticated;
drop policy if exists duty_links_select on public.duty_links;
create policy duty_links_select on public.duty_links for select to authenticated
  using ((select private.manages_duty()));
drop policy if exists duty_sheet_changes_select on public.duty_sheet_changes;
create policy duty_sheet_changes_select on public.duty_sheet_changes for select to authenticated
  using ((select private.sees_duty()));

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
  select coalesce((select private.is_admin()) or ((select private.get_my_role()) is not null and (select private.in_duty_area())), false);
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

commit;

notify pgrst, 'reload schema';

select 'Atualização 2.28.0 aplicada' as resultado,
       (select count(*) from public.duty_links) as folhas_ligadas,
       has_function_privilege('service_role', 'public.apply_duty_sheet(text, jsonb, text)', 'execute')
         and not has_function_privilege('authenticated', 'public.apply_duty_sheet(text, jsonb, text)', 'execute') as permissoes_deve_ser_true;
