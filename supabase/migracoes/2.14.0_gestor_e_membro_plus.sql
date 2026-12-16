-- =====================================================================
-- Gestão de Pessoas MI — actualização 2.14.0
-- 1. Gestor de Sector: acrescenta, altera e remove pessoas (membros, internos e alunos) do seu sector,
--    com os perfis Membro Plus, Membro Clássico, Consulta ou Sem Acesso; só as move dentro do seu sector.
-- 2. Membro Plus: deixa de ler as fichas e as ausências completas da enfermaria. Recebe, pela função
--    public.get_sector_directory(), só os nomes (e a identificação dos Internos e Alunos) e as ausências
--    como «Ausência», sem motivo nem notas. Continua a ver os estágios, mas não as avaliações,
--    nem o histórico de colocações das outras pessoas, nem (se estiver numa Coordenação) as fichas do grupo Direção.
-- Correr uma vez no SQL Editor do Supabase (depois da actualização 2.13.0), ANTES de publicar a app 2.14.0.
-- =====================================================================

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
revoke execute on function private.gestor_manages(text) from public, anon;
grant execute on function private.gestor_manages(text) to authenticated;

-- (v2.14.0) Diretório da enfermaria para o perfil Membro Plus: pessoas do seu sector só com o nome
-- (e, nos Internos e Alunos, os números de identificação) e as ausências apenas como «Ausência», sem motivo nem notas.
create or replace function public.get_sector_directory()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.get_my_role();
  v_my_id text := private.get_my_member_id();
begin
  if v_role is distinct from 'membro_plus' then
    return jsonb_build_object('members', '[]'::jsonb, 'absences', '[]'::jsonb);
  end if;
  return jsonb_build_object(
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
        'period', a.period, 'reason', 'Ausência', 'status', a.status, 'notes', '', 'isMasked', true))
      from public.absences a join public.members m on m.id = a.member_id
      where a.status <> 'rejeitada' and m.team_member and m.role not in ('administrador', 'coordenador')
        and private.my_has_sector(m.sector) and m.id is distinct from v_my_id), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.get_sector_directory() from public, anon;
grant execute on function public.get_sector_directory() to authenticated;

drop policy if exists members_select on public.members;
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

drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.get_my_role()) = 'coordenador'
      and private.my_has_area(private.sector_area(sector))
      and role in ('gestor_sector', 'membro_plus', 'membro', 'consulta', 'sem_acesso')
    )
    -- (v2.14.0) O Gestor de Sector acrescenta pessoas ao seu sector, com perfis até Membro Plus.
    or (
      (select private.get_my_role()) = 'gestor_sector'
      and private.my_has_sector(sector)
      and role in ('membro_plus', 'membro', 'consulta', 'sem_acesso')
    )
  );

drop policy if exists members_update on public.members;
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

drop policy if exists members_delete on public.members;
create policy members_delete on public.members for delete to authenticated
  using (
    (select private.is_admin())
    or (id <> (select private.get_my_member_id()) and private.coord_manages(id, current_date, current_date))
    or private.gestor_manages(id)
  );

drop policy if exists absences_select on public.absences;
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id))
  );

do $$
declare t text;
begin
  foreach t in array array['intern_rotations', 'intern_evaluations', 'student_evaluations'] loop
    execute format('drop policy if exists %1$s_select on public.%1$I', t);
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
  end loop;
end
$$;

-- (v2.14.0) O Membro Plus deixa de consultar o grupo Direção e Coordenações e o histórico de colocações.
create or replace function private.i_am_dir()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) in ('coordenador', 'gestor_sector', 'consulta')
    and (
      ((select private.i_am_team()) and private.is_dir_sector((select private.get_my_sector())))
      or 'dir' = any(private.get_my_scopes())
    ), false);
$$;

drop policy if exists assignments_select on public.member_assignments;
create policy assignments_select on public.member_assignments for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or private.coord_sees(member_id)
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, current_date - 730, date '9999-12-31'))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta') and private.same_sector_member(member_id))
  );
