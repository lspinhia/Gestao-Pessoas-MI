-- Gestão de Pessoas MI — migração 2.20.0 (correr no SQL Editor do Supabase, depois das anteriores).
-- 1. O Gestor de Sector deixa de poder aprovar ou alterar as suas próprias ausências já decididas.
-- 2. O Membro Clássico deixa de receber o motivo das ausências dos colegas.
-- 3. Ausências sobrepostas da mesma pessoa passam a ser recusadas (excepto um estágio com outra ausência).
-- Não altera nem apaga nenhum registo existente. Pode ser executada mais do que uma vez sem problemas.
-- No fim, mostra as ausências sobrepostas que já existam, para as corrigir na app («sem sobreposições» se não houver).

begin;

drop policy if exists absences_insert on public.absences;
drop policy if exists absences_update on public.absences;
drop policy if exists absences_delete on public.absences;

create policy absences_insert on public.absences for insert to authenticated
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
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
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  )
  with check (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

create policy absences_delete on public.absences for delete to authenticated
  using (
    (select private.is_admin())
    or private.coord_manages(member_id, start_date, end_date)
    or ((select private.get_my_role()) = 'gestor_sector' and private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id()))
    or (member_id = (select private.get_my_member_id()) and status = 'pendente')
  );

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
           a.start_date, a.end_date, a.period, a.status
    from public.absences a join anon_pool p2 on p2.real_id = a.member_id
    where a.status <> 'rejeitada'
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('id', p.anon_id, 'sector', p.sector, 'category', p.category,
      'stayStartDate', p.stay_start_date, 'stayEndDate', p.stay_end_date, 'active', p.active, 'isAnonymous', true)) from anon_pool p), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', ab.anon_abs_id, 'memberId', ab.anon_id, 'startDate', ab.start_date,
      'endDate', ab.end_date, 'period', ab.period, 'reason', 'Ausência', 'status', ab.status, 'isAnonymous', true)) from anon_abs ab), '[]'::jsonb)
  into v_members, v_absences;
  return jsonb_build_object('members', v_members, 'absences', v_absences);
end;
$$;
revoke execute on function public.get_anonymous_aggregates() from public, anon;
grant execute on function public.get_anonymous_aggregates() to authenticated;

-- (d) Ausências sobrepostas (v2.20.0). Recusa uma ausência com dias (e turno) em comum com outra da mesma pessoa que
--     não esteja rejeitada. Excepção: um estágio pode coincidir com outra ausência (ex.: férias durante um estágio).
--     Só verifica quando a alteração pode criar a sobreposição: os registos antigos continuam a poder ser decididos.
create or replace function private.check_absence_overlap()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.absences;
begin
  if new.status = 'rejeitada' then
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
   limit 1;
  if found then
    raise exception 'Já existe uma ausência desta pessoa nestas datas (de % a %). Altere as datas ou corrija primeiro o registo existente.',
      to_char(v.start_date, 'DD/MM/YYYY'), to_char(v.end_date, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_absence_overlap() from public, anon, authenticated;

drop trigger if exists check_absence_overlap on public.absences;
create trigger check_absence_overlap
  before insert or update on public.absences
  for each row execute function private.check_absence_overlap();

commit;

with pares as (
  select m.name, m.sector, a.start_date as s1, a.end_date as e1, a.reason as r1, a.status as st1,
         b.start_date as s2, b.end_date as e2, b.reason as r2, b.status as st2
  from public.absences a
  join public.absences b on b.member_id = a.member_id and b.id > a.id
   and b.start_date <= a.end_date and b.end_date >= a.start_date
   and (a.period = 'full' or b.period = 'full' or a.period = b.period)
   and (a.reason = 'Estágio') = (b.reason = 'Estágio')
  join public.members m on m.id = a.member_id
  where a.status <> 'rejeitada' and b.status <> 'rejeitada'
)
select 'Actualização 2.20.0 aplicada' as resultado, name as pessoa, sector as enfermaria,
       r1 || ' (' || st1 || '): ' || to_char(s1, 'DD/MM/YYYY') || ' a ' || to_char(e1, 'DD/MM/YYYY') as registo_1,
       r2 || ' (' || st2 || '): ' || to_char(s2, 'DD/MM/YYYY') || ' a ' || to_char(e2, 'DD/MM/YYYY') as registo_2
from pares
union all
select 'Actualização 2.20.0 aplicada', 'sem sobreposições', '', '', '' where not exists (select 1 from pares)
order by 2, 4;
