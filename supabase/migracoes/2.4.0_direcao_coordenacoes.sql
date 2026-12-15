-- Gestão de Pessoas MI — actualização da base de dados para a versão 2.4.0
-- Executar uma vez no SQL Editor do Supabase (projecto «Gestão de Pessoas MI»). Pode ser repetido sem risco.
-- Direção e Coordenações: quem pertence à Direção ou a uma Coordenação passa a ver (só para consulta) as pessoas,
-- colocações e ausências da Direção e de todas as Coordenações, e a regra de cobertura conjunta «Direção/Coordenações».
-- Os restantes membros continuam sem ver esta informação. Cada coordenador continua a editar apenas a sua área.

-- Direção e Coordenações (grupo «DIR»): enfermarias sem área (Direção) ou marcadas como Coordenação.
create or replace function private.is_dir_sector(p_sector text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.area_id is null or s.is_coordination from public.sectors s where s.id = p_sector), false);
$$;

-- A pessoa autenticada pertence à Direção ou a uma Coordenação (e tem um perfil que consulta a equipa)?
-- Estes membros vêem (só para consulta) as pessoas e ausências da Direção e de todas as Coordenações.
create or replace function private.i_am_dir()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) in ('coordenador', 'gestor_sector', 'membro_plus', 'consulta')
    and private.is_dir_sector((select private.get_my_sector())), false);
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

drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (
    (select private.is_admin())
    or id = (select private.get_my_member_id())
    or private.coord_sees(id)
    or ((select private.i_am_dir()) and private.member_in_dir(id, current_date - 730, date '9999-12-31'))
    or (
      (select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus')
      and role not in ('administrador', 'coordenador')
      and sector = (select private.get_my_sector())
    )
  );

drop policy if exists assignments_select on public.member_assignments;
create policy assignments_select on public.member_assignments for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or private.coord_sees(member_id)
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, current_date - 730, date '9999-12-31'))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
  );

drop policy if exists absences_select on public.absences;
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or ((select private.get_my_role()) = 'coordenador' and private.member_in_area(member_id, (select private.get_my_area()), start_date, end_date))
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
  );

drop policy if exists rules_select on public.coverage_rules;
create policy rules_select on public.coverage_rules for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.i_am_dir()) and private.is_dir_sector(sector))
    or (
      (select private.get_my_role()) is not null
      and not private.is_dir_sector(sector)
      and (
        private.sector_area(sector) = (select private.get_my_area())
        or sector = (select private.get_my_sector())
      )
    )
  );

select 'Actualização 2.4.0 aplicada' as resultado;
