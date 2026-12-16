-- =====================================================================
-- Gestão de Pessoas MI — actualização 2.13.0
-- Coordenadores de Área: acesso total (leitura e escrita) à sua área e
-- acesso de CONSULTA à informação integral de todas as áreas
-- (pessoas e dados de ficha, colocações, ausências com o motivo, regras de cobertura,
--  estágios e avaliações de Internos e Alunos, registo de auditoria).
-- As regras de alteração (inserir, alterar, apagar) não mudam: continuam limitadas à área do coordenador.
-- Correr uma vez no SQL Editor do Supabase (depois da actualização 2.9.0), ANTES de publicar a app 2.13.0.
-- =====================================================================

-- Pessoas visíveis ao coordenador (v2.13.0): toda a informação de todas as áreas, só para consulta.
-- O que o coordenador pode alterar continua limitado à sua área (private.coord_manages).
create or replace function private.coord_sees(p_member text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.get_my_role()) = 'coordenador', false) and p_member is not null;
$$;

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
    -- Motivo: para administradores e coordenadores (todas as áreas, v2.13.0) mostram-se férias, folgas,
    -- estágios e descansos; baixas e licenças surgem sempre como «Ausência» nesta vista conjunta.
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', a.member_id, 'startDate', a.start_date, 'endDate', a.end_date,
        'period', a.period,
        'reason', case
          when not (v_admin or v_role = 'coordenador') then 'Ausência'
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

drop policy if exists absences_select on public.absences;
create policy absences_select on public.absences for select to authenticated
  using (
    (select private.is_admin())
    or member_id = (select private.get_my_member_id())
    or (select private.get_my_role()) = 'coordenador'
    or ((select private.i_am_dir()) and private.member_in_dir(member_id, start_date, end_date))
    or ((select private.get_my_role()) in ('gestor_sector', 'consulta', 'membro_plus') and private.same_sector_member(member_id))
  );

drop policy if exists rules_select on public.coverage_rules;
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

drop policy if exists audit_logs_select on public.audit_logs;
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
