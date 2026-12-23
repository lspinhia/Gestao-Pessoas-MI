-- =====================================================================
-- Gestão de Pessoas MI · Atualização 3.0.1
-- O Membro Plus passa a ver o motivo das ausências dos colegas da sua enfermaria
-- (exceto Coordenadores e Administradores). As notas continuam ocultas.
-- Correr uma vez no SQL Editor do Supabase. Produz efeito de imediato, também na versão 3.0.0.
-- Pode ser corrido mais do que uma vez sem prejuízo. Não altera nenhum registo.
-- =====================================================================
begin;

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
        'period', a.period, 'reason', a.reason, 'status', a.status, 'notes', '', 'isMasked', true))
      from public.absences a join public.members m on m.id = a.member_id
      where a.status <> 'rejeitada' and m.team_member and m.role not in ('administrador', 'coordenador')
        and private.my_has_sector(m.sector) and m.id is distinct from v_my_id), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.get_sector_directory() from public, anon;
grant execute on function public.get_sector_directory() to authenticated;

commit;

notify pgrst, 'reload schema';

select 'Atualização 3.0.1 aplicada' as resultado,
       (select prosrc like '%''reason'', a.reason%' from pg_proc
         where oid = 'public.get_sector_directory()'::regprocedure) as motivos_deve_ser_true;
