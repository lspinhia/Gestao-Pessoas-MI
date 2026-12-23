-- Pessoas inventadas, uma de cada perfil, e os registos que os ensaios de scripts/test-db.js usam.
insert into auth.users (id, email, email_confirmed_at)
select ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'u' || n || '@exemplo.pt', now() from generate_series(1, 11) n;
insert into public.members (id, user_id, name, email, sector, category, role) values
  ('admin',    '00000000-0000-0000-0000-000000000001', 'Admin',       'u1@exemplo.pt',  'Direção',   'Especialista', 'administrador'),
  ('coordA',   '00000000-0000-0000-0000-000000000002', 'Coord A',     'u2@exemplo.pt',  'Coord. A',  'Especialista', 'coordenador'),
  ('coordC',   '00000000-0000-0000-0000-000000000003', 'Coord C',     'u3@exemplo.pt',  'Coord. C',  'Especialista', 'coordenador'),
  ('gestor',   '00000000-0000-0000-0000-000000000004', 'Gestor 1D',   'u4@exemplo.pt',  'Med. 1-D',  'Interno Formação Específica', 'gestor_sector'),
  ('plus',     '00000000-0000-0000-0000-000000000005', 'Plus 1D',     'u5@exemplo.pt',  'Med. 1-D',  'Especialista', 'membro_plus'),
  ('membro',   '00000000-0000-0000-0000-000000000006', 'Membro 1D',   'u6@exemplo.pt',  'Med. 1-D',  'Especialista', 'membro'),
  ('consulta', '00000000-0000-0000-0000-000000000007', 'Consulta 1D', 'u7@exemplo.pt',  'Med. 1-D',  'Outro',        'consulta'),
  ('outro2A',  '00000000-0000-0000-0000-000000000008', 'Membro 2A',   'u8@exemplo.pt',  'Med. 2-A',  'Especialista', 'membro'),
  ('sem',      '00000000-0000-0000-0000-000000000009', 'Sem Acesso',  'u9@exemplo.pt',  'Med. 1-D',  'Aluno',        'sem_acesso'),
  ('novo',     '00000000-0000-0000-0000-000000000010', 'Novo 1D',     'u10@exemplo.pt', 'Med. 1-D',  'Especialista', 'membro'),
  ('interno',  '00000000-0000-0000-0000-000000000011', 'Interno 1D',  'u11@exemplo.pt', 'Med. 1-D',  'Interno Formação Específica', 'membro');
-- «novo» veio de outra enfermaria em 1 de junho de 2026.
delete from public.member_assignments;
insert into public.member_assignments (member_id, sector_id, start_date) select id, sector, '2024-01-01' from public.members where id <> 'novo';
insert into public.member_assignments (member_id, sector_id, start_date, end_date) values
  ('novo', 'Med. 1-D', '2026-06-01', null), ('novo', 'Med. 2-A', '2024-01-01', '2026-05-31');
update public.app_settings set email_notifications = true;
insert into public.absences (id, member_id, start_date, end_date, reason, status, notes, decision_note) values
  ('baixa',   'membro',  '2027-01-04', '2027-01-08', 'Baixa/Atestado', 'aprovada', 'NOTA-SECRETA', 'DECISAO-SECRETA'),
  ('pedido',  'membro',  '2027-02-01', '2027-02-05', 'Férias',         'pendente', '', ''),
  ('ferias',  'membro',  '2027-03-01', '2027-03-19', 'Férias',         'aprovada', '', ''),
  ('antiga',  'novo',    '2025-03-03', '2025-03-07', 'Licença',        'aprovada', '', ''),
  ('recente', 'novo',    '2026-09-07', '2026-09-11', 'Licença',        'aprovada', '', ''),
  ('area2A',  'outro2A', '2027-01-04', '2027-01-08', 'Licença',        'aprovada', 'NOTA-2A', ''),
  ('coord',   'coordC',  '2027-02-01', '2027-02-05', 'Férias',         'aprovada', '', '');
insert into public.vacation_entitlements (member_id, year, days, proposed_note) values ('membro', 2027, 25, 'NOTA-SECRETA');
insert into public.duty_rotation (id, start_date, pairs) values (1, '2027-01-04', '[[1,2],[2,1],[3,4],[4,3]]');
insert into public.duty_teams (member_id, team, start_date) values ('membro', 2, '2027-01-01'), ('novo', 4, '2027-01-01');
insert into public.duty_shifts (service, unit, shift_date, shift, slot, member_id, person_name) values
  ('interna', 'UI-1', '2027-01-12', 'noite', 1, 'membro', 'Membro'),
  ('interna', 'UI-1', '2027-01-12', 'dia',   1, 'novo',   'Novo'),
  ('interna', 'UI-1', '2027-01-13', 'noite', 1, null,     'Pessoa de Fora');
insert into public.duty_swaps (service, unit, shift_date, shift, out_member_id, in_member_id) values ('interna', 'UI-1', '2027-01-12', 'noite', 'membro', 'interno');
