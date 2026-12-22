-- Gestão de Pessoas MI v2.25.0: a escala da Urgência Interna passa a poder ser alterada turno a turno.
-- Correr uma vez no SQL Editor do Supabase, depois da 2.23.0 e ANTES de publicar a v2.25.0. Pode ser repetido sem problema.
-- Não altera nem apaga dados. Quem pode alterar é quem já importa: Administradores e Coordenadores das áreas com escalas.
begin;

drop policy if exists duty_shifts_write on public.duty_shifts;
create policy duty_shifts_write on public.duty_shifts for all to authenticated
  using ((select private.manages_duty())) with check ((select private.manages_duty()));

-- Auditoria: distingue os turnos da escala interna dos turnos extra e regista o nome e o lugar.
create or replace function private.audit_field_label(p_table text, p_key text)
returns text language sql immutable set search_path = '' as $$
  select ('{
    "members": {"title": "Título", "name": "Nome", "email": "E-mail", "sector": "Enfermaria", "category": "Categoria", "specialty": "Especialidade",
      "mecanografico": "N.º mecanográfico", "om_number": "N.º da Ordem", "medical_school": "Faculdade", "student_number": "N.º de aluno",
      "curricular_year": "Ano curricular", "role": "Perfil de acesso", "vacation_quota": "Dias de férias", "stay_start_date": "Início da permanência",
      "stay_end_date": "Fim da permanência", "intern_year": "Ano do internato", "intern_start_date": "Início do internato", "tutor_id": "Orientador/Tutor",
      "origin_service": "Serviço de origem", "training_notes": "Notas de formação", "active": "Activo", "team_member": "Membro da equipa",
      "job_title": "Função", "access_scopes": "Âmbitos de acesso", "user_id": "Conta de acesso", "invited_at": "Convite por aceitar"},
    "member_assignments": {"sector_id": "Enfermaria", "start_date": "Início", "end_date": "Fim", "notes": "Notas"},
    "absences": {"start_date": "Início", "end_date": "Fim", "period": "Período", "reason": "Razão", "status": "Estado", "notes": "Observações",
      "decision_note": "Nota da decisão", "change_type": "Pedido sobre a ausência aprovada", "change_start": "Novo início pedido",
      "change_end": "Novo fim pedido", "change_period": "Novo período pedido", "change_note": "Motivo do pedido"},
    "vacation_entitlements": {"year": "Ano", "days": "Dias do ano", "carried": "Dias de anos anteriores", "proposed_days": "Dias preenchidos pelo próprio",
      "proposed_carried": "Dias de anos anteriores preenchidos pelo próprio", "proposed_note": "Nota do próprio", "decision_note": "Nota da decisão"},
    "duty_shifts": {"service": "Urgência", "shift_date": "Data", "shift": "Turno", "slot": "Elemento", "member_id": "Pessoa", "person_name": "Nome na escala", "notes": "Notas"},
    "duty_swaps": {"service": "Urgência", "shift_date": "Data", "shift": "Turno", "out_member_id": "Sai", "out_name": "Sai (nome)",
      "in_member_id": "Entra", "in_name": "Entra (de fora do Serviço)", "notes": "Notas"},
    "duty_teams": {"team": "Equipa", "start_date": "Início", "end_date": "Fim"},
    "coverage_rules": {"category": "Categoria", "min_present": "Mínimo de presenças"},
    "app_settings": {"custom_holidays": "Feriados", "alert_only_working_days": "Alertas só em dias úteis",
      "idle_logout_minutes": "Minutos até terminar a sessão", "email_notifications": "Notificações por e-mail", "vacation_start_year": "Primeiro ano com férias transitadas",
      "vacation_carry_limit": "Data-limite das férias transitadas", "duty_areas": "Áreas com escalas"},
    "intern_rotations": {"title": "Estágio", "location": "Local", "rotation_type": "Tipo", "start_date": "Início", "end_date": "Fim", "notes": "Notas"},
    "intern_evaluations": {"evaluation_type": "Tipo", "residency_year": "Ano do internato", "subject": "Assunto", "evaluation_date": "Data",
      "jury_member_1": "Júri 1", "jury_member_2": "Júri 2", "jury_member_3": "Júri 3", "score": "Classificação", "notes": "Notas"},
    "student_evaluations": {"subject": "Assunto", "evaluation_date": "Data", "jury_member_1": "Júri 1", "jury_member_2": "Júri 2",
      "jury_member_3": "Júri 3", "score": "Classificação", "notes": "Notas"},
    "areas": {"name": "Nome", "color": "Cor", "active": "Activa"},
    "sectors": {"area_id": "Área", "label": "Nome", "color": "Cor", "active": "Activa"}
  }'::jsonb) -> p_table ->> p_key;
$$;
revoke execute on function private.audit_field_label(text, text) from public, anon, authenticated;

create or replace function private.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changes jsonb := '[]'::jsonb;
  v_action text := case tg_op when 'INSERT' then 'criar' when 'UPDATE' then 'editar' else 'eliminar' end;
  v_entity text;
  v_member text := case when tg_table_name = 'members' then v_row ->> 'id' when tg_table_name = 'duty_swaps' then v_row ->> 'out_member_id' else v_row ->> 'member_id' end;
  v_person text;
  v_sector text := '';
  v_area text;
  v_what text;
  v_dates text;
  v_actor public.members;
begin
  if private.flag('skip_audit') then return null; end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(jsonb_build_object('field', l.label,
             'old', private.audit_value(n.key, v_old -> n.key), 'new', private.audit_value(n.key, n.value)) order by n.key), '[]'::jsonb)
      into v_changes
      from jsonb_each(v_new) n
      cross join lateral (select private.audit_field_label(tg_table_name, n.key) as label) l
     where l.label is not null and n.value is distinct from v_old -> n.key;
    if v_changes = '[]'::jsonb then return null; end if;
  elsif tg_op = 'DELETE' and tg_table_name <> 'members' then
    -- Do que foi apagado fica o conteúdo. Na eliminação de uma ficha guarda-se só o nome (protecção de dados).
    select coalesce(jsonb_agg(jsonb_build_object('field', l.label, 'old', private.audit_value(o.key, o.value), 'new', '—') order by o.key), '[]'::jsonb)
      into v_changes
      from jsonb_each(v_old) o
      cross join lateral (select private.audit_field_label(tg_table_name, o.key) as label) l
     where l.label is not null and private.audit_value(o.key, o.value) <> '—';
  end if;

  if v_member is not null then
    if tg_table_name = 'members' then
      v_person := case when trim(v_row ->> 'title') in ('', 'Outro(a)') then trim(v_row ->> 'name')
        else trim(v_row ->> 'title') || ' ' || trim(v_row ->> 'name') end;
      v_sector := v_row ->> 'sector';
    else
      select private.person_label(m.id), m.sector into v_person, v_sector from public.members m where m.id = v_member;
      -- Registos apagados por arrasto, ao eliminar a ficha da pessoa: basta a entrada da ficha.
      if not found then return null; end if;
    end if;
  end if;
  v_dates := case when v_row ? 'start_date' then
    ' (' || to_char((v_row ->> 'start_date')::date, 'DD/MM/YYYY') ||
      coalesce(' a ' || to_char((v_row ->> 'end_date')::date, 'DD/MM/YYYY'), ' em diante') || ')' else '' end;

  case tg_table_name
    when 'members' then
      v_entity := 'membro';
      v_what := 'Ficha de ' || v_person || ' (' || v_sector || ' · ' || (v_row ->> 'category') || ')';
    when 'member_assignments' then
      v_entity := 'colocacao';
      v_sector := v_row ->> 'sector_id';
      v_what := 'Colocação de ' || v_person || ' em ' || v_sector || v_dates;
    when 'absences' then
      v_entity := 'ausencia';
      if tg_op = 'UPDATE' and v_new ->> 'status' is distinct from v_old ->> 'status' then
        v_action := case v_new ->> 'status' when 'aprovada' then 'aprovar' when 'rejeitada' then 'rejeitar' else 'editar' end;
      end if;
      if tg_op = 'UPDATE' and v_old ->> 'cancelled_at' is null and v_new ->> 'cancelled_at' is not null then
        v_action := 'cancelar';
      end if;
      v_what := 'Ausência de ' || v_person || ': ' || (v_row ->> 'reason') || v_dates ||
        case when tg_op = 'UPDATE' then '' else ', ' || (v_row ->> 'status') end;
    when 'vacation_entitlements' then
      v_entity := 'ferias';
      v_what := 'Dias de férias de ' || v_person || ' em ' || (v_row ->> 'year');
    when 'duty_shifts' then
      v_entity := 'escala';
      v_what := case when v_row ->> 'service' = 'interna' then 'Turno de ' else 'Turno extra de ' end || coalesce(v_person, v_row ->> 'person_name') || ': Urgência ' || initcap(v_row ->> 'service') || ', ' ||
        to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') || ' (' || (v_row ->> 'shift') || ')';
    when 'duty_swaps' then
      v_entity := 'troca';
      v_what := 'Troca na Urgência ' || initcap(v_row ->> 'service') || ', ' || to_char((v_row ->> 'shift_date')::date, 'DD/MM/YYYY') ||
        ' (' || (v_row ->> 'shift') || '): sai ' || coalesce(v_person, v_row ->> 'out_name') || ', entra ' ||
        coalesce(private.person_label(v_row ->> 'in_member_id'), nullif(v_row ->> 'in_name', ''), 'pessoa de fora do Serviço');
    when 'duty_teams' then
      v_entity := 'equipa_urgencia';
      v_what := 'Equipa ' || (v_row ->> 'team') || ' da Urgência Externa de ' || v_person || v_dates;
    when 'coverage_rules' then
      v_entity := 'regra';
      v_sector := v_row ->> 'sector';
      v_what := 'Regra de cobertura de ' || v_sector || ' · ' ||
        case when v_row ->> 'category' = 'TOTAL' then 'Total' else v_row ->> 'category' end || ': mínimo ' || (v_row ->> 'min_present');
    when 'app_settings' then
      v_entity := 'definicoes';
      v_what := 'Definições do Serviço';
    when 'intern_rotations' then
      v_entity := 'estagio';
      v_what := 'Estágio de ' || v_person || ': ' || (v_row ->> 'title') || v_dates;
    when 'intern_evaluations' then
      v_entity := 'avaliacao';
      v_what := 'Avaliação de ' || v_person || ' (' || to_char((v_row ->> 'evaluation_date')::date, 'DD/MM/YYYY') || ')';
    when 'student_evaluations' then
      v_entity := 'avaliacao_aluno';
      v_what := 'Avaliação do aluno ' || v_person || ' (' || to_char((v_row ->> 'evaluation_date')::date, 'DD/MM/YYYY') || ')';
    when 'areas' then
      v_entity := 'area';
      v_what := 'Área ' || (v_row ->> 'id') || ': ' || (v_row ->> 'name');
    else
      v_entity := 'enfermaria';
      v_sector := v_row ->> 'id';
      v_what := 'Enfermaria ' || (v_row ->> 'id') || ': ' || (v_row ->> 'label');
  end case;

  select * into v_actor from public.members where user_id = auth.uid() limit 1;
  select area_id into v_area from public.sectors where id = v_sector;
  insert into public.audit_logs (actor_id, actor_name, actor_role, area, sector, action, entity_type, entity_id, summary, changes)
  values (v_actor.id, coalesce(private.person_label(v_actor.id), 'Sistema'), coalesce(v_actor.role, ''), coalesce(v_area, ''), coalesce(v_sector, ''),
          v_action, v_entity, v_row ->> 'id', v_what, v_changes);
  return null;
end;
$$;
revoke execute on function private.write_audit() from public, anon, authenticated;

commit;

select 'Atualização 2.25.0 aplicada' as resultado,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'duty_shifts') as regras_deve_ser_2;
