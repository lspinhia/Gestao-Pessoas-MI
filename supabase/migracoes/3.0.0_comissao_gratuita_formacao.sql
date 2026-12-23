-- =====================================================================
-- Gestão de Pessoas MI · Atualização 3.0.0
-- Nova razão de ausência: «Comissão Gratuita - Formação».
-- Correr uma vez no SQL Editor do Supabase, ANTES de publicar a versão 3.0.0.
-- Pode ser corrido mais do que uma vez sem prejuízo. Não altera nenhum registo existente.
-- =====================================================================
begin;

-- 1. A tabela das ausências passa a aceitar a nova razão.
alter table public.absences drop constraint if exists absences_reason_check;
alter table public.absences add constraint absences_reason_check
  check (reason in ('Férias', 'Folgas', 'Baixa/Atestado', 'Descanso compensatório', 'Estágio', 'Licença', 'Comissão Gratuita - Formação', 'Outro'));

-- 2. A vista «Serviço» mostra-a pelo nome, como as férias e os estágios.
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
    -- estágios, descansos e comissões gratuitas de formação; baixas e licenças surgem sempre como «Ausência» nesta vista conjunta.
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', a.member_id, 'startDate', a.start_date, 'endDate', a.end_date,
        'period', a.period,
        'reason', case
          when not (v_admin or v_role = 'coordenador') then 'Ausência'
          when a.reason in ('Férias', 'Folgas', 'Estágio', 'Descanso compensatório', 'Comissão Gratuita - Formação') then a.reason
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

commit;

notify pgrst, 'reload schema';

select 'Atualização 3.0.0 aplicada' as resultado,
       (select pg_get_constraintdef(oid) like '%Comissão Gratuita - Formação%' from pg_constraint
         where conname = 'absences_reason_check' and conrelid = 'public.absences'::regclass) as nova_razao_deve_ser_true;
