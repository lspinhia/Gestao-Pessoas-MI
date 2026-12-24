// Página inicial (v2.24.0): o que cada perfil precisa de ver ao abrir a app.
// Só reúne informação que o utilizador já pode consultar nos outros separadores.
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  App.Views = App.Views || {};
  var D = App.Dates;
  var esc = function (s) { return App.escapeHtml(s); };
  var num = function (v) { return D.formatNumberPT(v); };
  var WEEK = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  var AHEAD = 14;      // dias dos alertas
  var DUTY_AHEAD = 60; // dias em que se procuram os próximos turnos
  var MAX = 6;         // linhas por quadro

  function weekday(iso) { return WEEK[new Date(iso + 'T00:00:00Z').getUTCDay()]; }

  function dayText(iso, today) {
    if (iso === today) return 'Hoje';
    if (iso === D.addDaysISO(today, 1)) return 'Amanhã';
    return weekday(iso).slice(0, 3) + ', ' + D.formatDatePT(iso);
  }

  function periodText(a) {
    var p = App.CONFIG.PERIODS[a.period];
    return D.formatDatePT(a.startDate) + (a.endDate !== a.startDate ? ' a ' + D.formatDatePT(a.endDate) : '') + (a.period !== 'full' && p ? ' (' + p.label + ')' : '');
  }

  function card(id, title, body, link) {
    return '<section class="card home-card" id="home-' + id + '"><div class="card-header"><h3 class="card-title">' + title + '</h3>' +
      (link ? '<button type="button" class="btn btn-ghost btn-sm" data-home-route="' + link[0] + '"' + (link[2] ? ' data-home-view="' + link[2] + '"' : '') + '>' + link[1] + '</button>' : '') + '</div>' + body + '</section>';
  }

  function list(items, empty) {
    return items.length ? '<ul class="home-list">' + items.slice(0, MAX).join('') + '</ul>' + (items.length > MAX
      ? '<ul class="home-list home-rest hidden">' + items.slice(MAX).join('') + '</ul><button type="button" class="btn btn-ghost btn-sm" data-home-more>Mostrar mais ' + (items.length - MAX) + '</button>' : '') : '<p class="home-empty">' + empty + '</p>';
  }

  // Enfermarias que interessam a quem gere: as suas (Gestor, Consulta); null = todas (Administrador e, desde a v3.1.0, Coordenador).
  function scopeSectors(user) {
    var P = App.Store.Permissions;
    if (P.isAdmin() || user.role === 'coordenador') return null;
    return P.getVisibleSectors().map(function (s) { return s.id || s; });
  }

  function inScope(scope, sector) { return !scope || scope.indexOf(sector) >= 0; }

  // ---------------------------------------------------------------------------
  // Quadros pessoais
  // ---------------------------------------------------------------------------
  function dutyCard(user, today) {
    var to = D.addDaysISO(today, DUTY_AHEAD);
    var mine = App.Duty.list(today, to).filter(function (e) { return e.memberId === user.id; });
    var warned = {};
    App.Duty.warnings(today, to).forEach(function (w) { if (w.memberId === user.id) w.keys.forEach(function (k) { warned[k] = w.text; }); });
    return card('turnos', 'Os Meus Próximos Turnos', list(mine.map(function (e) {
      var w = warned[e.memberId + '|' + e.iso + '|' + e.shift];
      return '<li><strong>' + dayText(e.iso, today) + '</strong><span>' + App.Duty.serviceLabel(e) + ', ' + App.Duty.SHIFTS[e.shift].toLowerCase() + ' <small>' + App.Duty.hours(e.iso, e.shift) + '</small>' +
        (w ? ' <span class="over-mark" data-tooltip="' + esc(w) + '">⚠</span>' : '') + '</span></li>';
    }), 'Sem turnos de urgência nos próximos ' + DUTY_AHEAD + ' dias.'), ['escalas', 'Ver escalas']);
  }

  function absencesCard(user, today) {
    var recent = D.addDaysISO(today, -30);
    // Por gozar ou por decidir e, durante 30 dias, os pedidos recusados ou cancelados.
    var mine = App.Store.getState().absences.filter(function (a) {
      if (a.memberId !== user.id) return false;
      if (a.status === 'rejeitada') return String(a.decidedAt || a.cancelledAt || '').slice(0, 10) >= recent;
      return a.endDate >= today || a.status === 'pendente';
    }).sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });
    var toFix = {};
    App.Store.getSickVacations(user.id).forEach(function (x) { toFix[x.vacation.id] = true; });
    return card('ausencias', 'As Minhas Ausências e Pedidos', list(mine.map(function (a) {
      var st = App.absenceStatus(a);
      return '<li><button type="button" class="member-name-link" data-home-absence="' + esc(a.id) + '">' + esc(a.reason) + '</button><span>' + periodText(a) + ' <span class="badge badge-status-' + esc(st.id) + '">' + esc(st.label) + '</span>' +
        (toFix[a.id] ? ' <span class="badge badge-over" data-tooltip="Há uma baixa nestes dias: as férias têm de ser corrigidas para lhe devolver os dias.">⚠ Férias por corrigir</span>' : '') + '</span></li>';
    }), 'Sem ausências marcadas nem pedidos em curso.'), ['aprovacoes', 'Ver todos']);
  }

  function vacationCard(user, today) {
    var year = Number(today.slice(0, 4));
    var rows = [year, year + 1].map(function (y) {
      var v = App.Store.getMemberVacationBalance(user.id, y);
      return '<li><strong>' + y + '</strong><span><b class="home-big">' + num(v.remainingDays) + '</b> de ' + num(v.quota) + ' dias por gozar' +
        (v.pendingDays > 0 ? ' <small>(' + num(v.pendingDays) + ' por aprovar)</small>' : '') + ' ' + App.Vacations.overBadge(v) +
        (v.proposal ? ' <span class="badge badge-status-pendente">Dias por validar</span>' : '') + '</span></li>';
    });
    return card('ferias', 'As Minhas Férias', '<ul class="home-list">' + rows.join('') + '</ul>', ['aprovacoes', 'Férias por ano']);
  }

  // ---------------------------------------------------------------------------
  // Quadros de quem gere
  // ---------------------------------------------------------------------------
  function decideCard(alerts) {
    var S = App.Store;
    var work = S.getPendingVacationWork();
    var name = function (id) { return esc(App.formatMemberName(S.getMemberById(id))); };
    var items = S.getSickVacationsToFix().map(function (x) {
      return '<li><button type="button" class="member-name-link" data-home-absence="' + esc(x.vacation.id) + '">' + name(x.vacation.memberId) + '</button><span><span class="over-mark">⚠</span> Férias por corrigir (' + periodText(x.vacation) + '): há uma baixa nestes dias</span></li>';
    }).concat(alerts.pendingApprovals.map(function (a) {
      return '<li><button type="button" class="member-name-link" data-home-absence="' + esc(a.id) + '">' + name(a.memberId) + '</button><span>' + esc(a.reason) + ', ' + periodText(a) + '</span></li>';
    }), work.changes.map(function (a) {
      return '<li><strong>' + name(a.memberId) + '</strong><span>' + (a.change.type === 'cancelar' ? 'Pede para cancelar: ' : 'Pede para alterar: ') + esc(a.reason) + ', ' + periodText(a) + '</span></li>';
    }), work.proposals.map(function (v) {
      return '<li><strong>' + name(v.memberId) + '</strong><span>Dias de férias de ' + v.year + ' por validar: ' + num(v.proposedDays) + '</span></li>';
    }));
    return card('decidir', 'Por Decidir' + (items.length ? ' <span class="nav-badge">' + items.length + '</span>' : ''), list(items, 'Nada por decidir.'), ['aprovacoes', 'Abrir Aprovações']);
  }

  function absentCard(user, scope, snap, today) {
    var mineFirst = function (r) { return user.role === 'coordenador' && App.Store.Permissions.hasArea(App.getSectorArea(r.sector)) ? 1 : 0; };
    var rows = snap.memberRows.filter(function (r) { return r.absent > 0 && r.name && inScope(scope, r.sector); })
      .sort(function (a, b) { return mineFirst(b) - mineFirst(a) || a.sector.localeCompare(b.sector, 'pt') || a.name.localeCompare(b.name, 'pt'); });
    return card('hoje', 'Ausentes Hoje' + (rows.length ? ' (' + rows.length + ')' : ''), list(rows.map(function (r) {
      var p = r.period ? ' (' + (App.CONFIG.PERIODS[r.period] || {}).label + ')' : '';
      return '<li><strong>' + esc(r.name) + '</strong><span>' + esc(r.sector) + ' · ' + esc(r.reason || 'Ausência') + esc(p) + '</span></li>';
    }), 'Ninguém está ausente hoje.'), ['calendarios', 'Ver o dia', today]);
  }

  function alertsCard(scope, alerts, today) {
    var S = App.Store;
    var items = alerts.upcomingCoverageAlerts.filter(function (al) { return inScope(scope, al.sector); }).map(function (al) {
      var cat = al.category === 'TOTAL' ? 'Total' : App.getCategoryMeta(al.category).short || al.category;
      return { iso: al.date, html: '<li><button type="button" class="member-name-link" data-home-day="' + esc(al.date) + '">' + dayText(al.date, today) + '</button><span><span class="over-mark">⚠</span> Cobertura, ' + esc(al.sector) + ' (' + esc(cat) + '): ' + num(al.actualPresent) + ' de ' + al.minPresent + '</span></li>' };
    });
    if (S.Permissions.canSeeAllDuty()) {
      App.Duty.warnings(today, D.addDaysISO(today, AHEAD)).forEach(function (w) {
        var m = S.getMemberById(w.memberId);
        if (scope && (!m || !inScope(scope, m.sector))) return;
        items.push({ iso: w.iso, html: '<li><strong>' + esc(w.name) + '</strong><span><span class="over-mark">⚠</span> ' + esc(w.text) + '</span></li>' });
      });
    }
    // Folhas do Google que não se conseguiram ler e nomes novos por confirmar (v2.28.0).
    if (S.Permissions.canViewDuty() && S.Permissions.canManageDuty()) {
      (S.getState().dutyLinks || []).forEach(function (l) {
        if (l.error && l.month >= today.slice(0, 7)) items.push({ iso: '', html: '<li><strong>Escala da ' + l.unit + ', ' + l.month.slice(5) + '/' + l.month.slice(0, 4) + '</strong><span><span class="over-mark">⚠</span> A folha não foi atualizada: ' + esc(l.error) + '</span></li>' });
      });
      var unknown = App.Views.Escalas.unknownNames();
      if (unknown.length) items.push({ iso: '', html: '<li><strong>Escalas</strong><span><span class="over-mark">⚠</span> Nomes novos por confirmar: ' + esc(unknown.map(function (n) { return n.name; }).join(', ')) + '</span></li>' });
    }
    items.sort(function (a, b) { return a.iso.localeCompare(b.iso); });
    return card('alertas', 'Alertas dos Próximos ' + AHEAD + ' Dias' + (items.length ? ' (' + items.length + ')' : ''), list(items.map(function (x) { return x.html; }), 'Sem alertas de cobertura nem das escalas.'));
  }

  // Presentes e ausentes de cada área, para o pop-up com os nomes: { id: { present, absent, p, a } }.
  var areaTips = {};

  function areasCard(snap, alerts) {
    var areas = areaTips = {};
    snap.memberRows.forEach(function (r) {
      var id = App.getSectorArea(r.sector);
      if (!id || App.isStudentCategory(r.category)) return;
      var a = areas[id] = areas[id] || { present: 0, absent: 0, p: [], a: [] };
      var half = r.period ? (App.CONFIG.PERIODS[r.period] || {}).label || 'meio dia' : '';
      var entry = function (x) { return { n: r.name || 'Sem nome', c: (App.getCategoryMeta(r.category) || {}).short || r.category, x: x }; };
      a.present += r.present;
      a.absent += r.absent;
      if (r.present > 0) a.p.push(entry(half ? 'meio dia' : ''));
      if (r.absent > 0) a.a.push(entry((r.reason || 'Ausência') + (half ? ', ' + half.toLowerCase() : '')));
    });
    // Áreas A a D e depois as restantes, pela ordem configurada.
    var order = App.CONFIG.AREAS.map(function (x) { return x.id; });
    var rank = function (id) { var i = order.indexOf(id); return (App.AREA_BADGES[id] ? 0 : 1000) + (i < 0 ? 500 : i); };
    var count = function (id, kind, html, label) {
      return '<button type="button" class="tip-count" data-rich-tip="home:' + kind + '|' + esc(id) + '" aria-label="' + esc(label + ' em ' + App.getAreaMeta(id).name) + ': ver nomes">' + html + '</button>';
    };
    var body = Object.keys(areas).sort(function (x, y) { return rank(x) - rank(y); }).map(function (id) {
      var meta = App.getAreaMeta(id);
      var n = alerts.upcomingCoverageAlerts.filter(function (al) { return App.getSectorArea(al.sector) === id; }).length;
      return '<div class="home-area" style="--area:' + esc(meta.color) + ';"><span>' + esc(meta.name) + '</span><div>' +
        count(id, 'p', '<b class="home-big">' + num(areas[id].present) + '</b> presentes', num(areas[id].present) + ' presentes') + ' ' +
        count(id, 'a', '(ausentes ' + num(areas[id].absent) + ')', num(areas[id].absent) + ' ausentes') + '</div>' +
        (n ? '<small class="over-mark">⚠ ' + n + (n === 1 ? ' alerta' : ' alertas') + ' em ' + AHEAD + ' dias</small>' : '<small>Sem alertas de cobertura</small>') + '</div>';
    }).join('');
    return card('areas', 'O Serviço Hoje', (snap.isWorkingDay ? '' : '<p class="home-empty">Hoje não é dia útil.</p>') + '<div class="home-areas">' + body + '</div>', ['servico', 'Abrir Serviço']);
  }

  if (App.RichTips) {
    App.RichTips.register('home', function (arg) {
      var kind = arg.charAt(0);
      var t = areaTips[arg.slice(2)];
      if (!t) return '';
      var cls = kind === 'p' ? 'rt-present' : 'rt-absent';
      return '<div class="rt-title">' + esc(App.getAreaMeta(arg.slice(2)).name) + '</div><div class="rt-sec ' + cls + '-title">' + (kind === 'p' ? 'Presentes' : 'Ausentes') + ' (' + t[kind].length + ')</div>' +
        App.Views.Servico.namesList(t[kind], cls);
    });
  }

  function backupCard(today) {
    var last = App.Backup && App.Backup.getServiceLastBackup ? App.Backup.getServiceLastBackup() : null;
    var days = last ? Math.max(0, Math.floor((Date.now() - Date.parse(last)) / 86400000)) : null;
    var text = days === null ? 'Ainda não há registo de nenhuma cópia completa.'
      : 'Última cópia completa: <strong>' + D.formatDatePT(last.slice(0, 10)) + '</strong> (' + (days === 0 ? 'há menos de um dia' : days === 1 ? 'há 1 dia' : 'há ' + days + ' dias') + ').';
    return card('copia', 'Cópia de Segurança', '<p class="home-empty">' + (days === null || days > 7 ? '<span class="over-mark">⚠</span> ' : '') + text + '</p>', ['definicoes', 'Abrir Configuração']);
  }

  function render() {
    var S = App.Store;
    var P = S.Permissions;
    var user = S.getCurrentUser();
    var today = D.todayISO();
    var isMember = App.isMemberRole(user.role);
    var inTeam = user.teamMember !== false && !!S.getMemberById(user.id) && user.role !== 'consulta';
    var hol = D.getHoliday(today, S.getState().settings.customHolidays || []);
    var top = '';
    var cards = [];
    if (!isMember) {
      var scope = scopeSectors(user);
      var alerts = S.getUpcomingAlerts({ covDaysAhead: AHEAD, evalDaysAhead: 30 });
      var snap = S.getDaySnapshot(today, { includePending: false });
      if (P.canViewServiceOverview()) top = areasCard(snap, alerts);
      if (user.role !== 'consulta') cards.push(decideCard(alerts));
      cards.push(alertsCard(scope, alerts, today));
      if (!P.isAdmin()) cards.push(absentCard(user, scope, snap, today));
      if (P.isAdmin()) cards.push(backupCard(today));
    }
    if (inTeam) {
      if (P.canViewDuty() && (isMember || S.getState().dutyTeams.concat(S.getState().dutyShifts).some(function (x) { return x.memberId === user.id; }) || !P.isAdmin())) cards.push(dutyCard(user, today));
      cards.push(absencesCard(user, today), vacationCard(user, today));
    }
    return '<div class="stack-md"><div class="home-hello"><div><h3>Olá, ' + esc(App.formatMemberName(user)) + '</h3><p>' + weekday(today) + ', ' + D.formatDatePT(today) + (hol ? ' · ' + esc(hol.name) : '') + '</p></div>' +
      '<div class="home-actions">' + '<button type="button" class="btn btn-secondary" data-home-route="calendarios">Calendários</button></div></div>' +
      top + '<div class="home-grid">' + cards.join('') + '</div></div>';
  }

  function bind(container) {
    var on = function (sel, fn) { container.querySelectorAll(sel).forEach(function (el) { el.addEventListener('click', function () { fn(el); }); }); };
    var openDay = function (iso) { App.Views.Calendars.openDay(iso); App.Router.navigate('calendarios'); };
    on('[data-home-more]', function (el) { el.previousElementSibling.classList.remove('hidden'); el.remove(); });
    on('[data-home-absence]', function (el) { App.Modals.openAbsenceModal({ absenceId: el.getAttribute('data-home-absence') }); });
    on('[data-home-day]', function (el) { openDay(el.getAttribute('data-home-day')); });
    on('[data-home-route]', function (el) {
      var day = el.getAttribute('data-home-view');
      if (day) openDay(day);
      else App.Router.navigate(el.getAttribute('data-home-route'));
    });
  }

  App.Views.Home = { render: render, bind: bind };
})(typeof window !== 'undefined' ? window : this);
