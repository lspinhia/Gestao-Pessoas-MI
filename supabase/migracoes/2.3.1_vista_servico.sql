-- Gestão de Pessoas MI — actualização da base de dados para a versão 2.3.1 (inclui a 2.3.0)
-- Executar uma vez no SQL Editor do Supabase (projecto «Gestão de Pessoas MI»). Pode ser repetido sem risco.
-- Altera apenas a função da vista «Serviço»: nas outras áreas os coordenadores vêem só «Ausência» (sem o motivo),
-- e a função passa a devolver os mínimos de cobertura por categoria (sem dados pessoais) para o painel de cobertura por área.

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
      where m.active = true and m.role <> 'sem_acesso'), '[]'::jsonb),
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
          when not (v_admin or private.member_in_area(a.member_id, v_area, a.start_date, a.end_date)) then 'Ausência'
          when a.reason in ('Férias', 'Folgas', 'Estágio', 'Descanso compensatório') then a.reason
          else 'Ausência' end))
      from public.absences a join public.members m on m.id = a.member_id
      where a.status = 'aprovada' and m.active = true and a.start_date <= p_to and a.end_date >= p_from), '[]'::jsonb),
    -- Mínimos de cobertura por enfermaria e categoria (e total), para o painel de cobertura por área. Sem dados pessoais.
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object('sector', r.sector, 'category', r.category, 'minPresent', r.min_present))
      from public.coverage_rules r where r.min_present > 0), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.get_service_overview(date, date) from public, anon;
grant execute on function public.get_service_overview(date, date) to authenticated;

select 'Actualização 2.3.1 aplicada' as resultado;
