/*
 * Dados FICTÍCIOS para as capturas de ecrã dos manuais.
 * Nenhum nome corresponde a pessoas reais do Serviço. Corre dentro da página
 * (Modo Local) através de page.evaluate(seedDemo, opcoes).
 */
'use strict';

async function seedDemo(opts) {
  var App = window.App;
  var S = App.Store;
  var year = opts.year;
  var first = ['Ana', 'Beatriz', 'Carlos', 'Diana', 'Eduardo', 'Filipa', 'Gonçalo', 'Helena', 'Igor', 'Joana', 'Leonor', 'Miguel',
    'Nuno', 'Olga', 'Pedro', 'Rita', 'Sofia', 'Tiago', 'Vera', 'Rui', 'Marta', 'Inês', 'Jorge', 'Clara', 'Duarte', 'Teresa',
    'Hugo', 'Lara', 'Bruno', 'Catarina', 'Mafalda', 'Rodrigo', 'Raquel', 'Simão', 'Paula', 'André', 'Vasco', 'Matilde',
    'Afonso', 'Carolina', 'Frederico', 'Luísa', 'Martim', 'Patrícia', 'Salvador', 'Benedita', 'Henrique', 'Madalena'];
  var last = ['Amaral', 'Barros', 'Coelho', 'Dias', 'Esteves', 'Faria', 'Gaspar', 'Honrado', 'Infante', 'Jardim', 'Lacerda',
    'Macedo', 'Nogueira', 'Orvalho', 'Pacheco', 'Quaresma', 'Rebelo', 'Seabra', 'Tavares', 'Valente', 'Xavier', 'Zuzarte',
    'Brandão', 'Cordeiro', 'Damasceno', 'Figueira', 'Garrido', 'Leitão', 'Morgado', 'Pestana', 'Sarmento', 'Teixeira',
    'Vilela', 'Abreu', 'Bettencourt', 'Carmo', 'Fontes', 'Godinho', 'Louro', 'Monteiro', 'Novais', 'Paixão', 'Rosado',
    'Simões', 'Torres', 'Viana', 'Aguiar', 'Belo'];
  var n = 0;
  function nextName() {
    var f = first[n % first.length];
    var l = last[(n * 7 + 3 + Math.floor(n / first.length) * 5) % last.length];
    n++;
    return f + ' ' + l;
  }
  function email(name) {
    return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '.') + '@exemplo.pt';
  }
  var ids = {};
  async function person(p) {
    var name = p.name || nextName();
    var res = await S.saveMember(Object.assign({
      name: name, email: email(name), category: 'Especialista', role: 'membro', vacationQuota: 25, active: true, title: ''
    }, p, { name: name }));
    var saved = S.getState().members.find(function (m) { return m.name === name; });
    return saved;
  }

  // Administrador (utilizador activo nas capturas)
  var admin = await person({ name: 'Marta Valente', title: 'Dr.ª', sector: 'Direção', category: 'Especialista', role: 'administrador' });
  S.getState().demoUserId = admin.id;
  if (S.setDemoUser) S.setDemoUser(admin.id);
  ids.admin = admin.id;
  await person({ name: 'Henrique Seabra', title: 'Dr.', sector: 'Direção', category: 'Especialista', role: 'administrador' });
  var coords = {};
  for (var area of ['A', 'B', 'C', 'D']) {
    coords[area] = await person({ title: 'Dr.', sector: 'Coord. ' + area, category: 'Especialista', role: 'coordenador' });
  }
  var wards = ['Med. 3-B', 'Med. 3-C', 'Med. 1-A', 'Med. 1-B', 'Med. 1-C', 'Med. 1-D', 'Med. 2-A', 'Med. 2-C', 'UCIMI', 'Med. 2-B', 'Med. 2-D', 'Med. 2-F'];
  var team = [];
  var specs = [];
  for (var wi = 0; wi < wards.length; wi++) {
    var w = wards[wi];
    var g = await person({ title: 'Dr.ª', sector: w, category: 'Especialista', role: 'gestor_sector' });
    team.push(g); specs.push(g);
    for (var k = 0; k < 3; k++) {
      var e = await person({ title: k % 2 ? 'Dr.' : 'Dr.ª', sector: w, category: 'Especialista', role: k === 0 ? 'membro_plus' : 'membro' });
      team.push(e); specs.push(e);
    }
    for (var k2 = 0; k2 < 2; k2++) {
      var ife = await person({ sector: w, category: 'Interno Formação Específica', role: 'membro', internYear: ((wi + k2) % 5 + 1) + '.º Ano',
        internStartDate: (year - ((wi + k2) % 5)) + '-01-02', tutorId: specs[specs.length - 1 - k2].id, specialty: 'Medicina Interna', vacationQuota: 22 });
      team.push(ife);
    }
    if (wi % 2 === 0) {
      var ifg = await person({ sector: w, category: 'Interno Formação Geral', role: 'membro', internYear: 'IFG', internStartDate: year + '-01-02',
        tutorId: specs[specs.length - 2].id, specialty: 'Formação Geral', vacationQuota: 22 });
      team.push(ifg);
    }
    if (wi % 3 === 0) {
      var al = await person({ sector: w, category: 'Aluno', role: 'sem_acesso', stayStartDate: year + '-11-03', stayEndDate: (year + 1) + '-01-30',
        tutorId: specs[specs.length - 1].id, studentNumber: String(57000 + wi), vacationQuota: 0 });
      team.push(al);
    }
  }
  // Utilizador fora da equipa
  try {
    await S.saveMember({ name: 'Secretariado Clínico', email: 'secretariado@exemplo.pt', teamMember: false, jobTitle: 'Secretariado',
      role: 'consulta', sector: 'Direção', category: 'Outro', accessScopes: ['area:B', 'area:D'], active: true });
  } catch (e) { console.warn(e.message); }

  // Regras de cobertura
  for (var w2 of wards) {
    try { await S.saveCoverageRule(w2, 'TOTAL', 3); } catch (e) {}
    try { await S.saveCoverageRule(w2, 'Especialista', 2); } catch (e) {}
  }

  // Ausências (aprovadas e pendentes) à volta do mês de referência
  var reasons = ['Férias', 'Férias', 'Férias', 'Folgas', 'Formação', 'Baixa', 'Congresso'];
  var valid = (App.CONFIG.ABSENCE_REASONS || []).map(function (r) { return r.id; });
  function pad(x) { return String(x).padStart(2, '0'); }
  function iso(y, m, d) {
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }
  var m0 = opts.month;
  var people = team.filter(function (p) { return p.category !== 'Aluno'; });
  for (var i = 0; i < people.length; i++) {
    var p = people[i];
    var reason = reasons[i % reasons.length];
    if (valid.indexOf(reason) < 0) reason = 'Férias';
    var start = 1 + ((i * 5) % 24);
    var len = reason === 'Férias' ? 5 + (i % 6) : (reason === 'Baixa' ? 3 : 1 + (i % 2));
    try {
      await S.saveAbsence({ memberId: p.id, startDate: iso(year, m0, start), endDate: iso(year, m0, start + len - 1), reason: reason,
        status: 'aprovada', period: (i % 11 === 0 && len === 1) ? 'morning' : 'full' });
    } catch (e) { console.warn(e.message); }
    if (i % 2 === 0) {
      try {
        await S.saveAbsence({ memberId: p.id, startDate: iso(year, m0 - 3 + (i % 5), 3 + (i % 15)), endDate: iso(year, m0 - 3 + (i % 5), 7 + (i % 15)),
          reason: 'Férias', status: 'aprovada' });
      } catch (e) {}
    }
    if (i % 9 === 4) {
      try {
        await S.saveAbsence({ memberId: p.id, startDate: iso(year, m0 + 1, 5 + (i % 10)), endDate: iso(year, m0 + 1, 9 + (i % 10)),
          reason: 'Férias', status: 'pendente', notes: 'Pedido de férias' });
      } catch (e) {}
    }
  }

  // Estágios e avaliações de internos
  var interns = team.filter(function (p) { return p.category === 'Interno Formação Específica'; });
  for (var j = 0; j < interns.length; j++) {
    try {
      await S.saveInternRotation({ memberId: interns[j].id, title: ['Cardiologia', 'Nefrologia', 'Gastrenterologia', 'Pneumologia', 'Infecciologia'][j % 5],
        location: 'Hospital de Exemplo', rotationType: j % 3 === 0 ? 'interno' : 'externo', startDate: iso(year, 1 + (j % 10), 1), endDate: iso(year, 3 + (j % 10), 0) });
    } catch (e) {}
    if (j % 2 === 0) {
      try {
        await S.saveInternEvaluation({ memberId: interns[j].id, evaluationDate: iso(year, m0, 9 + (j % 12)), evaluationType: 'anual',
          residencyYear: interns[j].internYear, subject: 'Avaliação anual', score: j % 4 === 0 ? '' : String(16 + (j % 4)),
          juryMember1: specs[j % specs.length].name, juryMember2: specs[(j + 3) % specs.length].name });
      } catch (e) {}
    }
  }
  return { members: S.getState().members.length, absences: S.getState().absences.length };
}

if (typeof module !== 'undefined') module.exports = { seedDemo: seedDemo };
