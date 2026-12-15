-- =====================================================================
-- Gestão de Pessoas MI — actualização 2.9.0
-- 1. Convites por e-mail enviados pelos Administradores (coluna invited_at).
-- 2. Utilizadores fora da equipa (ex.: Secretariado): têm conta, perfil e função (texto livre), mas não
--    aparecem nas listas, calendários, contagens, cobertura nem análises.
-- 3. Âmbitos de acesso múltiplos (áreas, enfermarias, Direção), atribuídos por um Administrador.
--    As regras de segurança (RLS) passam a usar estes âmbitos.
-- Correr uma vez no SQL Editor do Supabase (depois da actualização 2.7.0).
-- Depois, criar a Edge Function «convidar-utilizador» (ver supabase/functions/convidar-utilizador).
-- =====================================================================

alter table public.members add column if not exists invited_at timestamptz;
alter table public.members add column if not exists team_member boolean not null default true;
alter table public.members add column if not exists job_title text not null default '';
alter table public.members add column if not exists access_scopes text[] not null default '{}';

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
    where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' limit 1), '{}'::text[]);
$$;

create or replace function private.i_am_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select team_member from public.members
    where user_id = (select auth.uid()) and active = true and role <> 'sem_acesso' limit 1), false);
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

-- Pessoas visíveis ao coordenador: na sua área nos últimos 2 anos ou no futuro
create or replace function private.coord_sees(p_member text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.get_my_role()) = 'coordenador'
    and private.member_in_my_areas(p_member, (current_date - 730), date '9999-12-31');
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

-- A pessoa autenticada pertence à Direção ou a uma Coordenação (e tem um perfil que consulta a equipa)?
-- Estes membros vêem (só para consulta) as pessoas e ausências da Direção e de todas as Coordenações.
create or replace function private.i_am_dir()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) in ('coordenador', 'gestor_sector', 'membro_plus', 'consulta')
    and (
      ((select private.i_am_team()) and private.is_dir_sector((select private.get_my_sector())))
      or 'dir' = any(private.get_my_scopes())
    ), false);
$$;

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
    'private.my_has_sector(text)', 'private.member_in_my_areas(text, date, date)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- Dados anónimos da enfermaria para o perfil Membro (sem nomes, e-mails ou notas)
create or replace function public.get_anonymous_aggregates()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
  v_my_id text := private.get_my_member_id();
  v_my_sector text := private.get_my_sector();
  v_members jsonb;
  v_absences jsonb;
begin
  if v_role is distinct from 'membro' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb);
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
           a.start_date, a.end_date, a.period, a.reason, a.status
    from public.absences a join anon_pool p2 on p2.real_id = a.member_id
    where a.status <> 'rejeitada'
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('id', p.anon_id, 'sector', p.sector, 'category', p.category,
      'stayStartDate', p.stay_start_date, 'stayEndDate', p.stay_end_date, 'active', p.active, 'isAnonymous', true)) from anon_pool p), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', ab.anon_abs_id, 'memberId', ab.anon_id, 'startDate', ab.start_date,
      'endDate', ab.end_date, 'period', ab.period, 'reason', ab.reason, 'status', ab.status, 'isAnonymous', true)) from anon_abs ab), '[]'::jsonb)
  into v_members, v_absences;
  return jsonb_build_object('members', v_members, 'absences', v_absences);
end;
$$;
revoke execute on function public.get_anonymous_aggregates() from public, anon;
grant execute on function public.get_anonymous_aggregates() to authenticated;

-- Vista do Serviço para coordenadores e administradores: quem está ausente em todas as áreas.
-- Só nome, categoria, área, enfermaria e ausências aprovadas; motivos de saúde ou licença surgem apenas como «Ausência».
create or replace function public.get_service_overview(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
  v_admin boolean := private.is_admin();
  v_area text := private.get_my_area();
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
    -- Motivo: na própria área (ou para administradores) mostram-se férias, folgas, estágios e descansos;
    -- baixas e licenças surgem sempre como «Ausência». Nas outras áreas, só «Ausência».
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', a.member_id, 'startDate', a.start_date, 'endDate', a.end_date,
        'period', a.period,
        'reason', case
          when not (v_admin or private.member_in_my_areas(a.member_id, a.start_date, a.end_date)) then 'Ausência'
          when a.reason in ('Férias', 'Folgas', 'Estágio', 'Descanso compensatório') then a.reason
          else 'Ausência' end))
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
-- Perfis: administrador (todo o Serviço) · coordenador (a sua área) · gestor_sector, membro_plus, consulta (a sua enfermaria)
--         · membro (apenas o próprio) · sem_acesso.
revoke all on public.areas, public.sectors, public.members, public.member_assignments, public.absences, public.coverage_rules,
  public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations, public.audit_logs from anon;
grant select, insert, update, delete on public.areas, public.sectors, public.members, public.member_assignments, public.absences,
  public.coverage_rules, public.app_settings, public.intern_rotations, public.intern_evaluations, public.student_evaluations to authenticated;
grant select, insert on public.audit_logs to authenticated;

do $$
declare t text; pol record;
begin
  foreach t in array array['areas', 'sectors', 'members', 'member_assignments', 'absences', 'coverage_rules', 'app_settings',
                           'intern_rotations', 'intern_evaluations', 'student_evaluations', 'audit_logs'] loop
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
      (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
      and role not in ('administrador', 'coordenador')
      and private.my_has_sector(sector)
    )
  );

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
  );

create policy members_update on public.members for update to authenticated
  using (
    (select private.is_admin())
    or id = (select private.get_my_member_id()) and (select private.get_my_role()) = 'coordenador'
    or private.coord_manages(id, current_date, current_date)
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
  );

create policy members_delete on public.members for delete to authenticated
  using (
    (select private.is_admin())
    or (id <> (select private.get_my_member_id()) and private.coord_manages(id, current_date, current_date))
  );

-- COLOCAÇÕES
create policy assignments_select on public.member_assignments for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or private.coord_sees(member_id)
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, current_date - 730, date '9999-12-31'))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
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

-- AUSÊNCIAS: o coordenador gere as ausências das pessoas que estavam na sua área nas datas pedidas.
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or ((select private.get_my_role()) = 'coordenador' and private.member_in_my_areas(member_id, start_date, end_date))
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
  );

create policy absences_insert on public.absences for insert to authenticated
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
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
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  )
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

create policy absences_delete on public.absences for delete to authenticated
  using (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

-- REGRAS DE COBERTURA (por enfermaria)
create policy rules_select on public.coverage_rules for select to authenticated
  using (
    (select private.is_admin())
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
-- Alterar: administrador, coordenador da área, gestor da enfermaria.
do $$
declare t text;
begin
  foreach t in array array['intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
    execute format($f$
      create policy %1$s_select on public.%1$I for select to authenticated
        using (
          (select private.is_admin())
          or private.coord_sees(member_id)
          or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
          or (%2$s and member_id = (select private.get_my_member_id()))
        )$f$, t, case when t = 'student_evaluations' then 'false' else 'true' end);
    execute format($f$
      create policy %1$s_write on public.%1$I for all to authenticated
        using (
          (select private.is_admin())
          or (member_id <> (select private.get_my_member_id()) and private.coord_manages(member_id, current_date - 730, date '9999-12-31'))
          or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
        )
        with check (
          (select private.is_admin())
          or (member_id <> (select private.get_my_member_id()) and private.coord_manages(member_id, current_date - 730, date '9999-12-31'))
          or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id))
        )$f$, t);
  end loop;
end
$$;

-- REGISTO DE AUDITORIA
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.get_my_role()) = 'coordenador' and area <> '' and private.my_has_area(area))
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and actor_role not in ('administrador', 'coordenador')
      and private.my_has_sector(sector)
    )
  );
create policy audit_logs_insert on public.audit_logs for insert to authenticated
  with check (actor_id is null or actor_id = (select private.get_my_member_id()));

-- (b) Autoria, área e enfermaria do registo de auditoria preenchidas pela base de dados.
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
