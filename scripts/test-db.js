// Ensaio das regras de acesso numa base de dados PostgreSQL verdadeira (v3.1.0). Corre antes de cada publicação.
//
//   node scripts/test-db.js        (usa psql e as variáveis PGHOST, PGPORT, PGUSER e PGPASSWORD)
//
// Cria uma base de dados temporária, instala o schema.sql duas vezes (tem de poder ser repetido), põe lá pessoas
// inventadas de cada perfil e confirma o que cada uma consegue ler e alterar. No fim apaga a base de dados.
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const DB = 'gpmi_ensaio_' + process.pid;
const root = path.join(__dirname, '..');
const USERS = { admin: 1, coordA: 2, coordC: 3, gestor: 4, plus: 5, membro: 6, consulta: 7, outro2A: 8, sem: 9, novo: 10, interno: 11 };

function psql(db, input, args) {
  const r = spawnSync('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-d', db].concat(args || []), { input: input || '', encoding: 'utf8' });
  if (r.error) throw new Error('Não foi possível executar o psql: ' + r.error.message);
  return { ok: r.status === 0, out: r.stdout.trim(), err: r.stderr.trim() };
}
function must(r, what) { if (!r.ok) throw new Error(what + ': ' + r.err); return r.out; }

// Executa SQL com a sessão de uma pessoa e desfaz tudo no fim.
function as(who, sql) {
  const claims = JSON.stringify({ sub: '00000000-0000-0000-0000-0000000000' + String(USERS[who]).padStart(2, '0'), email: 'u' + USERS[who] + '@exemplo.pt', role: 'authenticated', aal: 'aal1' });
  return psql(DB, "begin; select set_config('request.jwt.claims', '" + claims + "', true) \\g /dev/null\nset local role authenticated;\n" + sql + '\nrollback;');
}

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { passed += 1; return; }
  failures.push(name + (detail ? ' -> ' + detail : ''));
}
function equal(name, who, sql, expected) {
  const r = as(who, sql);
  check(who + ': ' + name, r.ok && r.out === expected, 'esperado «' + expected + '», obtido «' + (r.ok ? r.out : r.err) + '»');
}
function refused(name, who, sql, pattern) {
  const r = as(who, sql);
  check(who + ': ' + name, !r.ok && (!pattern || pattern.test(r.err)), r.ok ? 'foi aceite: ' + r.out : r.err);
}

const ids = (where) => "select coalesce(string_agg(id, ',' order by id), '') from public.absences" + (where ? ' where ' + where : '') + ';';
const dir = (key) => "select coalesce(string_agg(x ->> 'id', ',' order by x ->> 'id'), '') from jsonb_array_elements(public.get_sector_directory() -> '" + key + "') x;";
const nights = (fn) => "select coalesce(string_agg((x ->> 'memberId') || ' ' || (x ->> 'date'), ',' order by x ->> 'date', x ->> 'memberId'), '') from jsonb_array_elements(public." + fn + "() -> 'nights') x where x ->> 'date' between '2027-01-04' and '2027-01-13';";
const ALL = 'antiga,area2A,baixa,coord,ferias,pedido,recente';

function run() {
  // Leitura das ausências
  ['admin', 'coordA', 'coordC'].forEach((who) => {
    equal('lê as ausências de todas as áreas', who, ids(), ALL);
    equal('lê as notas', who, "select notes from public.absences where id = 'area2A';", 'NOTA-2A');
    equal('vê o motivo das baixas e licenças na vista do Serviço', who,
      "select string_agg(distinct x ->> 'reason', ',' order by x ->> 'reason') from jsonb_array_elements(public.get_service_overview('2027-01-01', '2027-01-31') -> 'absences') x;", 'Baixa/Atestado,Licença');
    equal('lê a escala completa', who, 'select count(*) from public.duty_shifts;', '3');
    equal('lê todas as fichas', who, 'select count(*) from public.members;', '11');
    equal('lê todos os dias de férias', who, 'select count(*) from public.vacation_entitlements;', '1');
  });
  equal('lê só as ausências da enfermaria', 'gestor', ids(), 'antiga,baixa,ferias,pedido,recente');
  equal('lê só as suas ausências na tabela', 'plus', ids(), '');
  equal('recebe só as ausências do tempo na enfermaria', 'plus', dir('absences'), 'baixa,ferias,pedido,recente');
  equal('não recebe notas', 'plus', "select public.get_sector_directory()::text like '%SECRETA%';", 'f');
  equal('não lê a tabela das ausências dos colegas', 'consulta', ids(), '');
  equal('recebe as ausências da enfermaria', 'consulta', dir('absenceRows'), 'antiga,baixa,ferias,pedido,recente');
  equal('recebe o motivo', 'consulta', "select x ->> 'reason' from jsonb_array_elements(public.get_sector_directory() -> 'absenceRows') x where x ->> 'id' = 'baixa';", 'Baixa/Atestado');
  equal('não recebe notas', 'consulta', "select public.get_sector_directory()::text like '%SECRETA%';", 'f');
  equal('recebe os dias de férias', 'consulta', "select jsonb_array_length(public.get_sector_directory() -> 'vacationRows');", '1');
  equal('não lê a tabela dos dias de férias', 'consulta', 'select count(*) from public.vacation_entitlements;', '0');
  equal('lê só as suas ausências', 'membro', ids(), 'baixa,ferias,pedido');
  equal('recebe os colegas sem nome nem motivo', 'interno', "select public.get_anonymous_aggregates()::text ~ '(Membro 1D|Baixa|Licença|SECRETA)';", 'f');
  equal('não lê nada', 'sem', "select (select count(*) from public.absences) + (select count(*) from public.members) + (select count(*) from public.sectors) + (select count(*) from public.change_signals) + jsonb_array_length(public.get_sector_directory() -> 'absences');", '0');

  // Alteração: os Coordenadores só na sua área
  const change = (id) => "with u as (update public.absences set notes = 'x' where id = '" + id + "' returning 1) select count(*) from u;";
  equal('altera ausências da sua área', 'coordC', change('baixa'), '1');
  equal('não altera ausências de outra área', 'coordA', change('baixa'), '0');
  equal('não altera fichas de outra área', 'coordA', "with u as (update public.members set title = 'x' where id = 'membro' returning 1) select count(*) from u;", '0');
  equal('altera a própria ficha', 'coordA', "with u as (update public.members set title = 'x' where id = 'coordA' returning 1) select count(*) from u;", '1');
  refused('não altera a escala de outra área', 'coordA', "insert into public.duty_shifts (service, shift_date, shift, member_id) values ('externa', '2027-01-20', 'noite', 'membro');", /row-level security/);
  equal('altera em qualquer área', 'admin', change('area2A'), '1');
  equal('não altera as suas próprias ausências aprovadas', 'membro', change('ferias'), '0');
  equal('não altera ausências dos colegas', 'plus', change('baixa'), '0');
  equal('não altera ausências dos colegas', 'consulta', change('baixa'), '0');
  const forma = "insert into public.absences (id, member_id, start_date, end_date, reason, status) values ('t', 'gestor', '2027-06-01', '2027-06-02', 'Férias', 'aprovada');";
  refused('não aprova as suas próprias férias', 'gestor', forma, /row-level security/);
  const evaluate = "insert into public.intern_evaluations (member_id, evaluation_type, evaluation_date, score) values ('gestor', 'anual', '2027-01-01', 20);";
  refused('não se avalia a si próprio', 'gestor', evaluate, /row-level security/);

  // Baixa durante as férias
  const sick = (from, to) => "insert into public.absences (id, member_id, start_date, end_date, reason, status) values ('doenca', 'membro', '" + from + "', '" + to + "', 'Baixa/Atestado', 'aprovada');";
  const after = "select string_agg(start_date || '/' || end_date || '/' || status, ',' order by start_date) from public.absences where member_id = 'membro' and reason = 'Férias' and start_date >= '2027-03-01';";
  const fix = "select public.correct_sick_vacation('ferias', 'doenca') \\g /dev/null\n";
  equal('divide as férias', 'coordC', sick('2027-03-08', '2027-03-10') + fix + after, '2027-03-01/2027-03-07/aprovada,2027-03-11/2027-03-19/aprovada');
  equal('encurta o fim das férias', 'gestor', sick('2027-03-15', '2027-03-25') + fix + after, '2027-03-01/2027-03-14/aprovada');
  equal('encurta o início das férias', 'admin', sick('2027-02-24', '2027-03-02') + fix + after, '2027-03-03/2027-03-19/aprovada');
  equal('cancela as férias que ficam sem dias', 'admin', sick('2027-03-01', '2027-03-19') + fix + after, '2027-03-01/2027-03-19/rejeitada');
  refused('não corrige férias de outra área', 'coordA', "select public.correct_sick_vacation('ferias', 'baixa');", /Sem permissão/);
  refused('não corrige as suas próprias férias', 'membro', "select public.correct_sick_vacation('ferias', 'baixa');", /Sem permissão/);
  refused('não regista férias por cima de uma baixa', 'coordC', "insert into public.absences (member_id, start_date, end_date, reason, status) values ('membro', '2027-01-05', '2027-01-06', 'Férias', 'aprovada');", /Já existe uma ausência/);
  refused('não regista licença por cima das férias', 'coordC', "insert into public.absences (member_id, start_date, end_date, reason, status) values ('membro', '2027-03-05', '2027-03-06', 'Licença', 'aprovada');", /Já existe uma ausência/);

  // Noites de urgência: rotação das equipas (2 no dia 4, 1 no dia 5, 4 no dia 6, 3 no dia 7…) e troca do dia 12
  const real = 'membro 2027-01-04,novo 2027-01-06,membro 2027-01-08,novo 2027-01-10,interno 2027-01-12,membro 2027-01-12';
  ['gestor', 'plus', 'consulta'].forEach((who) => equal('recebe as noites da enfermaria', who, nights('get_sector_directory'), real));
  equal('recebe as suas noites com o seu identificador', 'membro', nights('get_anonymous_aggregates').replace("where x", "where x ->> 'memberId' = 'membro' and x"), 'membro 2027-01-04,membro 2027-01-08,membro 2027-01-12');
  equal('recebe as noites dos colegas sem os identificar', 'interno', "select count(*) from jsonb_array_elements(public.get_anonymous_aggregates() -> 'nights') x where x ->> 'memberId' in ('membro', 'novo');", '0');

  // Sinais de alteração
  const signals = "select count(*) from public.change_signals where table_name = 'absences' and changed_at = now();";
  equal('uma alteração deixa um sinal', 'admin', change('baixa') + signals, '1\n1');
  equal('uma alteração sem linhas não deixa sinal', 'admin', change('nao-existe') + signals, '0\n0');
  equal('recebe os sinais', 'membro', "select count(*) > 0 from public.change_signals;", 't');
  refused('ninguém escreve sinais', 'admin', "insert into public.change_signals (table_name) values ('x');", /permission denied/);

  // E-mails: nem motivo nem notas
  const mail = psql(DB, "begin; update public.absences set status = 'rejeitada', decided_at = now(), decision_note = 'NOTA-SECRETA' where id = 'baixa'; set local role service_role; select public.absence_notification_payload('baixa', 'decisao'); rollback;");
  check('e-mail: sem motivo nem notas', mail.ok && /"status": "rejeitada"/.test(mail.out) && !/(Baixa|SECRETA|reason)/.test(mail.out), mail.out + mail.err);
}

try {
  must(psql('postgres', 'create database ' + DB + ';'), 'Criar a base de dados de ensaio');
  must(psql(DB, '', ['-f', path.join(root, 'scripts/db/supabase-stub.sql')]), 'Preparar o ensaio');
  const schema = path.join(root, 'supabase/schema.sql');
  must(psql(DB, '', ['-f', schema]), 'Instalar o schema.sql');
  must(psql(DB, '', ['-f', schema]), 'Repetir o schema.sql');
  must(psql(DB, '', ['-f', path.join(root, 'scripts/db/dados-ficticios.sql')]), 'Carregar os dados fictícios');
  run();
} catch (e) {
  failures.push(e.message);
} finally {
  psql('postgres', 'drop database if exists ' + DB + ';');
}
failures.forEach((f) => console.error('FALHOU  ' + f));
console.log(passed + ' verificações passaram, ' + failures.length + ' falharam.');
process.exit(failures.length ? 1 : 0);
