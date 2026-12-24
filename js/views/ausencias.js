/*
 * Separador «Ausências» (v3.0.0): três listas com os mesmos filtros, ordenação e exportações.
 *   ausencias            Todas as Ausências
 *   ausencias-gerais     todas menos os estágios
 *   ausencias-estagios   só os estágios que são ausências (externos), com o nome e o local
 * Substitui a antiga vista «6. Lista» dos Calendários. O Membro Clássico vê apenas as suas ausências; o Membro Plus vê também as dos colegas da
 * enfermaria (menos Coordenadores e Administradores), com o motivo mas sem as notas (v3.0.1), só dos períodos em que lá estiveram (v3.1.0).
 */
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;
  var INTERNSHIP = 'Estágio';

  var KINDS = {
    'ausencias': { title: 'Todas as Ausências', file: 'ausencias', empty: 'Sem ausências para os critérios selecionados.' },
    'ausencias-gerais': { title: 'Ausências Gerais', file: 'ausencias_gerais', empty: 'Sem ausências para os critérios selecionados.' },
    'ausencias-estagios': { title: 'Estágios', file: 'estagios', empty: 'Sem estágios para os critérios selecionados.' }
  };
  var STATUSES = [
    { id: 'pendente', label: 'Pendente' },
    { id: 'aprovada', label: 'Aprovada' },
    { id: 'rejeitada', label: 'Rejeitada' },
    { id: 'cancelada', label: 'Cancelada' }
  ];
  var DEFAULT_STATUS = ['pendente', 'aprovada'];

  var route = 'ausencias';
  var states = {};

  // Cada lista guarda os seus filtros enquanto a app está aberta; a área fica memorizada no dispositivo.
  function current() {
    if (!states[route]) {
      states[route] = Object.assign({ area: App.AreaFilter.create(route), sortBy: 'startDate', sortDir: 'desc' }, blankFilters());
    }
    return states[route];
  }

  function blankFilters() {
    return { category: 'ALL', memberId: 'ALL', reason: 'ALL', status: DEFAULT_STATUS.slice(), dates: 'all', from: '', to: '', search: '' };
  }

  function isInternshipList() { return route === 'ausencias-estagios'; }

  function ownOnly() {
    return App.Store.getCurrentUser().role === 'membro';
  }

  // Só se abre a lista de quem se pode consultar.
  function canOpenMember(memberId) {
    var me = App.Store.getCurrentUser();
    if (memberId === me.id || !App.isMemberRole(me.role)) return true;
    return !ownOnly() && App.Store.Permissions.canViewMember(App.Store.getMemberById(memberId));
  }

  function statusId(a) {
    return a.status === 'rejeitada' && a.cancelledAt ? 'cancelada' : a.status;
  }

  function statusIsDefault(val) {
    return Array.isArray(val) && val.length === DEFAULT_STATUS.length && DEFAULT_STATUS.every(function (s) { return val.indexOf(s) >= 0; });
  }

  function dateLimits(st) {
    if (st.dates === 'year') {
      var y = D.todayISO().slice(0, 4);
      return { from: y + '-01-01', to: y + '-12-31' };
    }
    return st.dates === 'range' ? { from: st.from, to: st.to } : { from: '', to: '' };
  }

  function internshipOf(absence, byAbsence) {
    var r = byAbsence[absence.id];
    return { title: r ? r.title : (absence.notes || '').replace(/^Estágio:\s*/, ''), location: r ? (r.location || '') : '' };
  }

  // Total de uma lista, sem os filtros do momento: pessoas ativas, aprovadas e pendentes (páginas dos grupos, v3.2.0).
  function countAll(kind) {
    var me = App.Store.getCurrentUser().id;
    var mine = ownOnly();
    var ids = {};
    App.Store.getActiveMembers().forEach(function (m) { ids[m.id] = true; });
    return App.Store.getState().absences.filter(function (a) {
      var isInternship = a.reason === INTERNSHIP;
      return ids[a.memberId] && (!mine || a.memberId === me) && DEFAULT_STATUS.indexOf(statusId(a)) >= 0 &&
        (kind === 'ausencias' || isInternship === (kind === 'ausencias-estagios'));
    }).length;
  }

  function getRecords() {
    var st = current();
    var data = App.Store.getState();
    var me = App.Store.getCurrentUser().id;
    var mine = ownOnly();
    var byId = {};
    App.Store.getActiveMembers().forEach(function (m) { byId[m.id] = m; });
    var byAbsence = {};
    (data.internRotations || []).forEach(function (r) { if (r.absenceId) byAbsence[r.absenceId] = r; });
    var holidays = data.settings.customHolidays || [];
    var limits = dateLimits(st);
    var q = App.normalizeSearch(st.search);

    var list = [];
    data.absences.forEach(function (a) {
      var m = byId[a.memberId];
      if (!m || (mine && a.memberId !== me)) return;
      var isInternship = a.reason === INTERNSHIP;
      if (route === 'ausencias-gerais' && isInternship) return;
      if (isInternshipList() && !isInternship) return;
      if (!mine) {
        if (!App.AreaFilter.allows(st.area, m.sector) || !App.Flt.match(st.category, m.category) || !App.Flt.match(st.memberId, m.id)) return;
      }
      if (!isInternshipList() && !App.Flt.match(st.reason, a.reason)) return;
      if (!App.Flt.match(st.status, statusId(a))) return;
      if ((limits.from && a.endDate < limits.from) || (limits.to && a.startDate > limits.to)) return;
      var stage = isInternship ? internshipOf(a, byAbsence) : { title: '', location: '' };
      if (q) {
        var hay = App.normalizeSearch([App.formatMemberName(m), m.sector, m.category, a.reason, a.notes || '', stage.title, stage.location].join(' '));
        if (hay.indexOf(q) < 0) return;
      }
      list.push({ absence: a, member: m, calc: D.calculateAbsenceDays(a, holidays), internship: stage });
    });

    var dir = st.sortDir === 'desc' ? -1 : 1;
    var keyOf = {
      startDate: function (x) { return x.absence.startDate; },
      endDate: function (x) { return x.absence.endDate; },
      member: function (x) { return App.formatMemberName(x.member); },
      sector: function (x) { return x.member.sector; },
      category: function (x) { return x.member.category; },
      reason: function (x) { return x.absence.reason; },
      internship: function (x) { return x.internship.title; },
      location: function (x) { return x.internship.location; },
      status: function (x) { return App.absenceStatus(x.absence).label; }
    };
    list.sort(function (x, y) {
      if (st.sortBy === 'workingDays') return (x.calc.workingDays - y.calc.workingDays) * dir;
      var key = keyOf[st.sortBy] || keyOf.startDate;
      return String(key(x)).localeCompare(String(key(y)), 'pt') * dir;
    });
    return list;
  }

  function memberName(id) {
    var m = App.Store.getMemberById(id);
    return m ? App.formatMemberName(m) : id;
  }

  function statusLabel(val) {
    return App.Flt.label(val, 'Todos', function (id) {
      var s = STATUSES.find(function (x) { return x.id === id; });
      return s ? s.label : id;
    });
  }

  function datesLabel(st) {
    if (st.dates === 'year') return 'Ano de ' + D.todayISO().slice(0, 4);
    if (st.dates !== 'range' || (!st.from && !st.to)) return '';
    if (!st.to) return 'Desde ' + D.formatDatePT(st.from);
    if (!st.from) return 'Até ' + D.formatDatePT(st.to);
    return D.formatDatePT(st.from) + ' a ' + D.formatDatePT(st.to);
  }

  // Filtros em uso, para as etiquetas do ecrã.
  function activeFilters() {
    var st = current();
    var out = [];
    if (!ownOnly()) {
      if (App.AreaFilter.isActive(st.area)) out.push({ key: 'area', label: App.AreaFilter.summary(st.area) });
      if (!App.Flt.isAll(st.category)) out.push({ key: 'category', label: 'Categoria: ' + App.Flt.label(st.category) });
      if (!App.Flt.isAll(st.memberId)) out.push({ key: 'memberId', label: 'Pessoa: ' + App.Flt.label(st.memberId, '', memberName) });
    }
    if (!isInternshipList() && !App.Flt.isAll(st.reason)) out.push({ key: 'reason', label: 'Razão: ' + App.Flt.label(st.reason) });
    if (!statusIsDefault(st.status)) out.push({ key: 'status', label: 'Estado: ' + statusLabel(st.status) });
    if (datesLabel(st)) out.push({ key: 'dates', label: datesLabel(st) });
    if (st.search.trim()) out.push({ key: 'search', label: 'Pesquisa: "' + st.search.trim() + '"' });
    return out;
  }

  function clearFilter(key) {
    var st = current();
    if (key === 'all' || key === 'area') App.AreaFilter.reset(st.area);
    if (key === 'all') { Object.assign(st, blankFilters()); return; }
    if (key === 'dates') { st.dates = 'all'; st.from = ''; st.to = ''; return; }
    if (key !== 'area') st[key] = blankFilters()[key];
  }

  function options(list, value) {
    return list.map(function (o) {
      return '<option value="' + App.escapeHtml(o.id) + '"' + (o.short ? ' data-short="' + App.escapeHtml(o.short) + '"' : '') + App.msSel(value, o.id) + '>' + App.escapeHtml(o.label) + '</option>';
    }).join('');
  }

  function multiSelect(key, allLabel, aria, list, value) {
    var usual = key === 'status' ? ' data-ms-usual="' + DEFAULT_STATUS.join(',') + '" data-ms-usual-text="Aprovadas e pendentes"' : '';
    return '<select class="input-select" multiple data-ms="' + allLabel + '"' + usual + ' data-abs-flt="' + key + '" aria-label="' + aria + '">' + options(list, value) + '</select>';
  }

  function renderFilters() {
    var st = current();
    var mine = ownOnly();
    var reasons = App.CONFIG.ABSENCE_REASONS.filter(function (r) { return route === 'ausencias' || r.id !== INTERNSHIP; });
    var people = mine ? [] : App.Store.getActiveMembers().map(function (m) {
      return { id: m.id, short: App.formatMemberName(m), label: App.formatMemberName(m) + ' (' + m.sector + ')' };
    }).sort(function (a, b) { return a.short.localeCompare(b.short, 'pt'); });
    var dateOpts = [['all', 'Todos os anos'], ['year', 'Este ano (' + D.todayISO().slice(0, 4) + ')'], ['range', 'Entre datas…']].map(function (o) {
      return '<option value="' + o[0] + '"' + (st.dates === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
    var chips = activeFilters();

    return (
      '<div class="toolbar-card no-print">' +
      (mine ? '<div class="toolbar-row"><span class="helper-text">Esta lista mostra apenas as suas ausências.</span></div>' : App.AreaFilter.render(st.area, 'abs')) +
      '  <div class="toolbar-row"><div class="filters-row">' +
      '    <input type="search" class="input" id="abs-search" placeholder="' + (isInternshipList() ? 'Pessoa, estágio, local ou nota…' : 'Pessoa, sector, razão ou nota…') + '" aria-label="Pesquisar na lista" value="' + App.escapeHtml(st.search) + '" />' +
      (mine ? '' : multiSelect('category', 'Todas as Categorias', 'Filtrar por categoria', App.CONFIG.CATEGORIES, st.category) +
        multiSelect('memberId', 'Todas as Pessoas', 'Filtrar por pessoa', people, st.memberId)) +
      (isInternshipList() ? '' : multiSelect('reason', 'Todas as Razões', 'Filtrar por razão', reasons, st.reason)) +
      multiSelect('status', 'Todos os Estados', 'Filtrar por estado', STATUSES, st.status) +
      '    <select class="input-select" id="abs-dates" aria-label="Filtrar por datas">' + dateOpts + '</select>' +
      (st.dates === 'range'
        ? '<label class="abs-date">De <input type="date" class="input" id="abs-from" value="' + App.escapeHtml(st.from) + '" /></label>' +
          '<label class="abs-date">Até <input type="date" class="input" id="abs-to" value="' + App.escapeHtml(st.to) + '" /></label>'
        : '') +
      (chips.length ? '<button type="button" class="btn btn-ghost btn-sm" data-abs-clear="all">Remover filtros</button>' : '') +
      '  </div></div>' +
      (chips.length
        ? '<div class="active-filters-strip no-print"><span class="active-filters-label">Filtros ativos:</span>' + chips.map(function (c) {
          return '<button type="button" class="active-filter-chip" data-abs-clear="' + c.key + '" title="Remover este filtro"><span>' + App.escapeHtml(c.label) + '</span><span class="chip-close" aria-hidden="true">✕</span></button>';
        }).join('') + '</div>'
        : '') +
      '</div>'
    );
  }

  function renderRow(item, sickIds) {
    var a = item.absence;
    var m = item.member;
    var P = App.Store.Permissions;
    var rMeta = App.getReasonMeta(a.reason);
    var middle = isInternshipList()
      ? '<td>' + App.escapeHtml(item.internship.title || '—') + '</td><td>' + App.escapeHtml(item.internship.location || '—') + '</td>'
      : '<td><span class="badge"' + (App.absTipAttr ? App.absTipAttr(a) : '') + ' style="background:' + rMeta.bg + ';color:' + rMeta.text + ';">' + App.escapeHtml(rMeta.label) + '</span></td>' +
        '<td>' + App.escapeHtml((App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full).label) + '</td>';
    return (
      '<tr>' +
      '<td>' + D.formatDatePT(a.startDate) + '</td>' +
      '<td>' + D.formatDatePT(a.endDate) + '</td>' +
      '<td>' + App.renderMemberLink(m) + '</td>' +
      '<td style="white-space:nowrap;">' + App.escapeHtml(m.sector) + '</td>' +
      '<td>' + App.escapeHtml(m.category) + '</td>' +
      middle +
      '<td class="num"><strong>' + D.formatNumberPT(item.calc.workingDays) + '</strong></td>' +
      '<td><span class="badge badge-status-' + App.escapeHtml(a.status) + '">' + App.escapeHtml(App.absenceStatus(a).label) + '</span>' +
      (App.Store.isOverBalance(a) ? ' <span class="badge badge-over">⚠ Excede o saldo</span>' : '') +
      (sickIds[a.id] ? ' <span class="badge badge-over" title="Há uma baixa nestes dias: as férias têm de ser corrigidas.">⚠ Férias por corrigir</span>' : '') + '</td>' +
      '<td class="no-print" style="white-space:nowrap;">' +
      '<button type="button" class="btn btn-secondary btn-xs" data-absence-id="' + App.escapeHtml(a.id) + '">' + (P.canEditAbsence(a) ? 'Editar' : 'Ver') + '</button>' +
      (P.canApproveAbsence(a) ? ' <button type="button" class="btn btn-success btn-xs" data-quick-approve="' + App.escapeHtml(a.id) + '">Aprovar</button>' : '') +
      '</td></tr>'
    );
  }

  function render() {
    var st = current();
    var records = getRecords();
    var sickIds = {};
    App.Store.getSickVacations().forEach(function (x) { sickIds[x.vacation.id] = true; });
    var sig = JSON.stringify([st.area, st.category, st.memberId, st.reason, st.status, st.dates, st.from, st.to, st.search, st.sortBy, st.sortDir]);
    var page = App.Pager.slice(route, records, sig);
    function th(key, label, isNum) {
      var on = st.sortBy === key;
      return '<th class="sortable' + (isNum ? ' num' : '') + '" data-sort-col="' + key + '" aria-sort="' + (on ? (st.sortDir === 'asc' ? 'ascending' : 'descending') : 'none') + '">' +
        App.escapeHtml(label + (on ? (st.sortDir === 'asc' ? ' ▲' : ' ▼') : '')) + '</th>';
    }
    return (
      '<div class="stack-md">' + renderFilters() +
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">' + KINDS[route].title + ' <span class="abs-count">' + records.length + (records.length === 1 ? ' registo' : ' registos') + '</span></h3>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="list-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="list-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="list-export-ics" title="Exportar a lista filtrada para Outlook / Google Calendar (.ics)">Exportar .ICS</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="list-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table cards"><thead><tr>' +
      th('startDate', 'Início') + th('endDate', 'Fim') + th('member', 'Pessoa') + th('sector', 'Sector') + th('category', 'Categoria') +
      (isInternshipList() ? th('internship', 'Estágio') + th('location', 'Local') : th('reason', 'Razão') + '<th>Período</th>') +
      th('workingDays', 'Dias Úteis', true) + th('status', 'Estado') + '<th class="no-print">Ações</th>' +
      '</tr></thead><tbody>' +
      (page.items.map(function (r) { return renderRow(r, sickIds); }).join('') || '<tr><td colspan="10" class="empty-state">' + KINDS[route].empty + '</td></tr>') +
      '</tbody></table></div>' + page.html +
      '</div></div>'
    );
  }

  // Título, filtros e tipo de lista que acompanham as exportações.
  function exportInfo() {
    var st = current();
    var parts = [];
    if (ownOnly()) parts.push('Pessoa: ' + memberName(App.Store.getCurrentUser().id));
    else {
      parts.push(App.AreaFilter.summary(st.area));
      if (!App.Flt.isAll(st.category)) parts.push('Categoria: ' + App.Flt.label(st.category));
      if (!App.Flt.isAll(st.memberId)) parts.push('Pessoa: ' + App.Flt.label(st.memberId, '', memberName));
    }
    if (!isInternshipList() && !App.Flt.isAll(st.reason)) parts.push('Razão: ' + App.Flt.label(st.reason));
    parts.push('Estado: ' + statusLabel(st.status));
    if (datesLabel(st)) parts.push(datesLabel(st));
    if (st.search.trim()) parts.push('Pesquisa: ' + st.search.trim());
    return { title: KINDS[route].title, file: KINDS[route].file, internships: isInternshipList(), summary: parts.join('  |  ') };
  }

  function exportCSV() {
    var info = exportInfo();
    var headers = ['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria'].concat(info.internships ? ['Estágio', 'Local'] : ['Razão', 'Período'],
      ['Dias Úteis', 'Estado', 'Excede o Saldo', 'Observações']);
    var rows = getRecords().map(function (it) {
      var a = it.absence;
      return [D.formatDatePT(a.startDate), D.formatDatePT(a.endDate), App.formatMemberName(it.member), it.member.sector, it.member.category].concat(
        info.internships ? [it.internship.title, it.internship.location] : [a.reason, (App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full).label],
        [D.formatNumberPT(it.calc.workingDays), App.absenceStatus(a).label, App.Store.isOverBalance(a) ? 'Sim' : '', a.notes || '']);
    });
    App.Store.exportCSV(info.file + '.csv', headers, rows);
    App.UI.toast('Ficheiro CSV exportado.', 'success');
  }

  function bind(container, rerender) {
    var st = current();
    function on(sel, ev, fn) {
      Array.prototype.forEach.call(container.querySelectorAll(sel), function (el) { el.addEventListener(ev, function (e) { fn(el, e); }); });
    }

    App.AreaFilter.bind(container, st.area, 'abs', rerender);
    on('[data-abs-flt]', 'change', function (el) {
      st[el.getAttribute('data-abs-flt')] = App.MultiSelect ? App.MultiSelect.value(el) : (el.value || 'ALL');
      rerender();
    });
    on('#abs-dates', 'change', function (el) { st.dates = el.value; rerender(); });
    on('#abs-from', 'change', function (el) { st.from = el.value; rerender(); });
    on('#abs-to', 'change', function (el) { st.to = el.value; rerender(); });
    on('[data-abs-clear]', 'click', function (el) { clearFilter(el.getAttribute('data-abs-clear')); rerender(); });
    on('#abs-search', 'input', function (el) {
      st.search = el.value;
      rerender();
      var again = global.document.getElementById('abs-search');
      if (again) {
        again.focus();
        again.setSelectionRange(again.value.length, again.value.length);
      }
    });
    on('[data-sort-col]', 'click', function (el) {
      var col = el.getAttribute('data-sort-col');
      if (st.sortBy === col) st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
      else { st.sortBy = col; st.sortDir = 'asc'; }
      rerender();
    });

    on('[data-absence-id]', 'click', function (el) { App.Modals.openAbsenceModal({ absenceId: el.getAttribute('data-absence-id') }); });
    on('[data-quick-approve]', 'click', async function (el) {
      try {
        await App.Store.decideAbsence(el.getAttribute('data-quick-approve'), 'aprovada', '');
        App.UI.toast('Ausência aprovada.', 'success');
        App.Modals.offerSickFix(el.getAttribute('data-quick-approve'));
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });

    on('#list-export-csv', 'click', exportCSV);
    on('#list-export-xlsx', 'click', async function () {
      try {
        var info = exportInfo();
        await App.XlsxExport.exportListXLSX(getRecords(), info.summary, info);
        App.UI.toast('Ficheiro XLSX exportado.', 'success');
      } catch (err) {
        App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
      }
    });
    on('#list-export-pdf', 'click', function () {
      App.PdfDialog.run({ key: 'cal-lista', title: 'PDF — ' + KINDS[route].title, sections: [{ id: 'observacoes', label: 'Coluna de observações' }] },
        function () { App.PdfExport.exportListPDF(getRecords(), exportInfo()); });
    });
    on('#list-export-ics', 'click', function () {
      try {
        var recs = getRecords();
        if (!recs.length) {
          App.UI.toast('Sem ausências filtradas para exportar.', 'warning');
          return;
        }
        App.IcsExport.exportAbsencesICS(recs, exportInfo().file + '_' + D.todayISO() + '.ics');
        App.UI.toast('Calendário .ICS exportado (' + recs.length + ' evento(s)).', 'success');
      } catch (err) {
        App.UI.toast('Erro ao exportar .ICS: ' + err.message, 'error');
      }
    });
  }

  App.Views = App.Views || {};
  App.Views.Absences = {
    KINDS: KINDS,
    setRoute: function (r) { if (KINDS[r]) route = r; },
    canOpenMember: canOpenMember,
    // Abre «Todas as Ausências» só com esta pessoa, sem outros filtros a esconder registos.
    openMember: function (memberId) {
      if (!memberId || !canOpenMember(memberId)) return;
      route = 'ausencias';
      clearFilter('all');
      current().memberId = [memberId];
      App.Router.navigate('ausencias');
    },
    state: current,
    getRecords: getRecords,
    countAll: countAll,
    exportInfo: exportInfo,
    render: render,
    bind: bind
  };
})(window);
