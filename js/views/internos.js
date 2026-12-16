(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var ui = {
    subTab: 'lista', // 'lista' | 'estagios' | 'avaliacoes' | 'mapa'
    ganttYear: D.parseISO(D.todayISO()).getFullYear(),
    ganttSector: 'ALL',
    search: '',
    areaFilter: App.AreaFilter.create('internos'),
    listSort: { key: 'name', dir: 'asc' },
    ganttCollapsed: {},
    evalCollapsed: {},
    lastEvalAlert: null,
    filters: {
      sector: 'ALL',
      category: 'ALL',
      startYear: 'ALL',
      tutorId: 'ALL',
      status: 'active' // 'active' | 'ALL' | 'inactive'
    },
    rotFilters: {
      sector: 'ALL',
      memberId: 'ALL',
      rotationType: 'ALL',
      year: String(D.parseISO(D.todayISO()).getFullYear())
    },
    evalFilters: {
      sector: 'ALL',
      memberId: 'ALL',
      evaluationType: 'ALL',
      residencyYear: 'ALL',
      year: 'ALL',
      status: 'ALL' // 'ALL' | 'scheduled' | 'graded'
    }
  };

  function buildSectorOptions(selectedVal) {
    var visible = App.Store.Permissions.getVisibleSectors();
    if (visible.length === 1) {
      return '<option value="' + App.escapeHtml(visible[0].id) + '" selected>' + App.escapeHtml(visible[0].label) + '</option>';
    }
    return '<option value="ALL">Todos os Sectores</option>' + visible.filter(function (s) {
      return App.AreaFilter.allows(ui.areaFilter, s.id);
    }).map(function (s) {
      return '<option value="' + App.escapeHtml(s.id) + '"' + App.msSel(selectedVal, s.id) + '>' + App.escapeHtml(s.label) + '</option>';
    }).join('');
  }

  function getEffectiveSectorFilter(rawVal) {
    var visible = App.Store.Permissions.getVisibleSectors();
    if (visible.length === 1) return visible[0].id;
    return rawVal || 'ALL';
  }

  function getInternSortValue(m, key) {
    if (key === 'category') return m.category || '';
    if (key === 'sector') return m.sector || '';
    if (key === 'specialty') return m.specialty || App.CONFIG.DEFAULT_SPECIALTY;
    if (key === 'tutor') {
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      return tutor ? (tutor.name || App.formatMemberName(tutor)) : '';
    }
    return m.name || App.formatMemberName(m);
  }

  function groupByConfiguredSector(items, getSectorFn) {
    var bySec = {};
    items.forEach(function (item) {
      var sec = getSectorFn(item) || 'Sem Sector';
      if (!bySec[sec]) bySec[sec] = [];
      bySec[sec].push(item);
    });
    var groups = [];
    App.CONFIG.SECTORS.forEach(function (s) {
      if (bySec[s.id] && bySec[s.id].length > 0) {
        groups.push({ sectorId: s.id, meta: s, items: bySec[s.id] });
        delete bySec[s.id];
      }
    });
    Object.keys(bySec).forEach(function (sec) {
      groups.push({ sectorId: sec, meta: App.getSectorMeta(sec), items: bySec[sec] });
    });
    return groups;
  }

  function getFilteredInterns(flt) {
    flt = flt || ui.filters;
    var sortKey = (ui.listSort && ui.listSort.key) || 'name';
    var sortDir = (ui.listSort && ui.listSort.dir) === 'desc' ? 'desc' : 'asc';
    return App.Store.getInterns().filter(function (m) {
      if (!App.Flt.match(flt.sector, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      if (!App.Flt.match(flt.category, m.category)) return false;
      if (!App.Flt.match(flt.startYear, m.internStartDate ? m.internStartDate.slice(0, 4) : '')) return false;
      if (!App.Flt.match(flt.tutorId, (m.tutorId || ''))) return false;
      if (!App.Flt.matchActive(flt.status, m)) return false;
      return true;
    }).sort(function (a, b) {
      var va = getInternSortValue(a, sortKey);
      var vb = getInternSortValue(b, sortKey);
      if (sortKey === 'tutor' && (!va || !vb) && va !== vb) {
        return va ? -1 : 1;
      }
      var cmp = va.localeCompare(vb, 'pt');
      if (cmp !== 0) return sortDir === 'desc' ? -cmp : cmp;
      var nameCmp = (a.name || App.formatMemberName(a)).localeCompare((b.name || App.formatMemberName(b)), 'pt');
      return sortDir === 'desc' && sortKey === 'name' ? -nameCmp : nameCmp;
    });
  }

  function getVisibleRotations() {
    var state = App.Store.getState();
    var visibleIds = {};
    App.Store.getInterns().forEach(function (m) { visibleIds[m.id] = m; });
    return (state.internRotations || []).filter(function (r) {
      return !!visibleIds[r.memberId];
    });
  }

  function getVisibleEvaluations() {
    var state = App.Store.getState();
    var visibleIds = {};
    App.Store.getInterns().forEach(function (m) { visibleIds[m.id] = m; });
    return (state.internEvaluations || []).filter(function (ev) {
      return !!visibleIds[ev.memberId];
    });
  }

  function getFilteredRotations() {
    var flt = ui.rotFilters;
    var effSec = getEffectiveSectorFilter(flt.sector);
    return getVisibleRotations().filter(function (r) {
      var m = App.Store.getMemberById(r.memberId);
      if (!m) return false;
      if (!App.Flt.match(effSec, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      if (!App.Flt.match(flt.memberId, r.memberId)) return false;
      if (!App.Flt.match(flt.rotationType, r.rotationType)) return false;
      if (!App.Flt.matchYearRange(flt.year, r.startDate, r.endDate)) return false;
      return true;
    }).sort(function (a, b) {
      return b.startDate.localeCompare(a.startDate);
    });
  }

  function getFilteredEvaluations() {
    var flt = ui.evalFilters;
    var effSec = getEffectiveSectorFilter(flt.sector);
    return getVisibleEvaluations().filter(function (ev) {
      var m = App.Store.getMemberById(ev.memberId);
      if (!m) return false;
      if (!App.Flt.match(effSec, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      if (!App.Flt.match(flt.memberId, ev.memberId)) return false;
      if (!App.Flt.match(flt.evaluationType, ev.evaluationType)) return false;
      if (!App.Flt.match(flt.residencyYear, (ev.residencyYear || ''))) return false;
      if (!App.Flt.isAll(flt.year) && (!ev.evaluationDate || !App.Flt.match(flt.year, ev.evaluationDate.slice(0, 4)))) return false;
      if (!App.Flt.matchEvalStatus(flt.status, ev)) return false;
      return true;
    }).sort(function (a, b) {
      return b.evaluationDate.localeCompare(a.evaluationDate);
    });
  }

  function formatFiltersSummary() {
    var parts = [
      'Sector: ' + App.Flt.label(ui.filters.sector, 'Todos'),
      'Tipologia: ' + App.Flt.label(ui.filters.category, 'Todas (IFE + IFG)'),
      'Ano Início: ' + App.Flt.label(ui.filters.startYear, 'Todos'),
      'Estado: ' + App.statusFilterLabel(ui.filters.status)
    ];
    if (ui.search) parts.push('Pesquisa: ' + ui.search);
    return parts.join('  |  ');
  }

  function renderKPIs() {
    var today = D.todayISO();
    var in30Days = D.addDaysISO(today, 30);
    var allInterns = App.Store.getInterns().filter(function (m) { return m.active !== false && App.AreaFilter.allows(ui.areaFilter, m.sector); });
    var ifeCount = allInterns.filter(function (m) { return m.category === 'Interno Formação Específica'; }).length;
    var ifgCount = allInterns.filter(function (m) { return m.category === 'Interno Formação Geral'; }).length;

    var activeToday = allInterns.filter(function (m) {
      return App.Store.isMemberActiveOnDate(m, today);
    });
    var todayAbsences = App.Store.getAbsencesOnDay(today, { includePending: false });
    var absentTodayIds = {};
    todayAbsences.forEach(function (a) {
      if (a.period === 'full') absentTodayIds[a.memberId] = true;
    });
    var presentTodayCount = activeToday.filter(function (m) { return !absentTodayIds[m.id]; }).length;

    var extToday = getVisibleRotations().filter(function (r) {
      var rm = App.Store.getMemberById(r.memberId);
      if (rm && !App.AreaFilter.allows(ui.areaFilter, rm.sector)) return false;
      return r.rotationType === 'externo' && r.startDate <= today && r.endDate >= today;
    }).length;

    var moves30 = allInterns.filter(function (m) {
      var startsSoon = m.stayStartDate && m.stayStartDate >= today && m.stayStartDate <= in30Days;
      var endsSoon = m.stayEndDate && m.stayEndDate >= today && m.stayEndDate <= in30Days;
      return startsSoon || endsSoon;
    }).length;

    return (
      '<div class="grid-4">' +
      '  <div class="kpi-card"><div class="kpi-label">Internos Visíveis (Ativos)</div><div class="kpi-value">' + allInterns.length + '</div><div class="kpi-sub">IFE: ' + ifeCount + ' · IFG: ' + ifgCount + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Presentes Hoje</div><div class="kpi-value" style="color:var(--primary);">' + presentTodayCount + ' <span style="font-size:15px;font-weight:500;color:var(--text-light);">/ ' + activeToday.length + '</span></div><div class="kpi-sub">Dentro do período de permanência</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Em Estágio Externo Hoje</div><div class="kpi-value" style="color:var(--warning);">' + extToday + '</div><div class="kpi-sub">Refletidos nos Calendários</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Entradas / Saídas (30d)</div><div class="kpi-value">' + moves30 + '</div><div class="kpi-sub">Inícios ou fins de permanência</div></div>' +
      '</div>'
    );
  }

  // (v2.14.0) Membro Plus: só o nome, a identificação e os estágios dos internos da sua enfermaria.
  function renderLimitedInternsList() {
    var today = D.todayISO();
    var effSector = getEffectiveSectorFilter(ui.filters.sector);
    var interns = getFilteredInterns(Object.assign({}, ui.filters, { sector: effSector }));
    var allRotations = getVisibleRotations();
    var rows = interns.map(function (m) {
      var sMeta = App.getSectorMeta(m.sector);
      var cMeta = App.getCategoryMeta(m.category);
      var myRots = allRotations.filter(function (r) { return r.memberId === m.id; });
      var activeRot = myRots.find(function (r) { return r.startDate <= today && r.endDate >= today; });
      var idSummary = App.formatMemberIdentification ? App.formatMemberIdentification(m) : '';
      return '<tr><td><strong>' + App.escapeHtml(App.formatMemberName(m)) + '</strong></td>' +
        '<td><span class="badge" style="background:' + cMeta.bg + ';color:' + cMeta.color + ';">' + App.escapeHtml(cMeta.short) + '</span></td>' +
        '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span></td>' +
        '<td>' + (idSummary ? App.escapeHtml(idSummary) : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td>' + (activeRot ? 'Em curso: ' + App.escapeHtml(activeRot.title) : '<span style="color:var(--text-light);font-size:12px;">' + myRots.length + ' estágio(s)</span>') + '</td></tr>';
    }).join('');
    return '<div class="card"><div class="card-header"><h3 class="card-title">Internos da Enfermaria (' + interns.length + ')</h3></div>' +
      '<div class="banner banner-info" style="margin-bottom:10px;"><div><strong>Perfil Membro Plus:</strong> vê os nomes, a identificação e os estágios dos internos da sua enfermaria; as avaliações e os restantes dados não estão disponíveis.</div></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Interno</th><th>Tipologia</th><th>Enfermaria</th><th>Identificação</th><th>Estágios</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="empty-state">Sem internos na sua enfermaria.</td></tr>') +
      '</tbody></table></div></div>';
  }

  function renderInternsListTab() {
    if (App.Store.Permissions.isLimitedViewer()) return renderLimitedInternsList();
    var canManage = App.Store.Permissions.canManageInterns();
    var user = App.Store.getCurrentUser();
    var year = D.parseISO(D.todayISO()).getFullYear();
    var today = D.todayISO();
    var effSector = getEffectiveSectorFilter(ui.filters.sector);
    var interns = getFilteredInterns(Object.assign({}, ui.filters, { sector: effSector }));
    var allRotations = getVisibleRotations();
    var allEvaluations = getVisibleEvaluations();

    var tutors = App.Store.getActiveMembers().filter(function (m) {
      return m.category === 'Especialista';
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    var startYearsMap = {};
    App.Store.getInterns().forEach(function (m) {
      if (m.internStartDate) startYearsMap[m.internStartDate.slice(0, 4)] = true;
    });
    var startYearList = Object.keys(startYearsMap).sort().reverse();

    var sectorOpts = buildSectorOptions(effSector);
    var catOpts = '<option value="ALL">Todas (IFE + IFG)</option>' + App.CONFIG.INTERN_CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c) + '"' + App.msSel(ui.filters.category, c) + '>' + App.escapeHtml(c) + '</option>';
    }).join('');
    var startYearOpts = '<option value="ALL">Todos os Inícios</option>' + startYearList.map(function (y) {
      return '<option value="' + App.escapeHtml(y) + '"' + App.msSel(ui.filters.startYear, y) + '>Início em ' + App.escapeHtml(y) + '</option>';
    }).join('');
    var tutorOpts = '<option value="ALL">Todos os Orientadores</option>' + tutors.map(function (t) {
      return '<option value="' + App.escapeHtml(t.id) + '"' + App.msSel(ui.filters.tutorId, t.id) + '>' + App.escapeHtml(App.formatMemberName(t)) + '</option>';
    }).join('');
    var statusOpts = '<option value="active"' + App.msSel(ui.filters.status, 'active') + '>Ativos</option>' +
      '<option value="ALL"' + App.msSel(ui.filters.status, 'ALL') + '>Todos</option>' +
      '<option value="inactive"' + App.msSel(ui.filters.status, 'inactive') + '>Inativos</option>';

    var rows = interns.map(function (m) {
      var sMeta = App.getSectorMeta(m.sector);
      var cMeta = App.getCategoryMeta(m.category);
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      var myRots = allRotations.filter(function (r) { return r.memberId === m.id; });
      var activeRot = myRots.find(function (r) { return r.startDate <= today && r.endDate >= today; });
      var myEvals = allEvaluations.filter(function (ev) { return ev.memberId === m.id; });
      var gradedEvals = myEvals.filter(function (ev) { return ev.score !== null && ev.score !== undefined && !isNaN(Number(ev.score)); });
      var scheduledCount = myEvals.length - gradedEvals.length;
      var avgScore = gradedEvals.length > 0
        ? App.formatScorePT(gradedEvals.reduce(function (acc, ev) { return acc + Number(ev.score); }, 0) / gradedEvals.length)
        : null;
      var stayLabel = 'Permanente';
      if (m.stayStartDate || m.stayEndDate) {
        stayLabel = (m.stayStartDate ? D.formatDatePT(m.stayStartDate) : '…') + ' a ' + (m.stayEndDate ? D.formatDatePT(m.stayEndDate) : '…');
      }
      var startLabel = m.internStartDate ? D.formatDatePT(m.internStartDate) : '—';
      var canRot = App.Store.Permissions.canManageRotation(m.id);
      var canEditM = canManage && App.Store.Permissions.canManageMember(m);
      var canEval = App.Store.Permissions.canManageEvaluation(m.id);

      var activeRotMeta = activeRot ? (App.CONFIG.ROTATION_TYPES[activeRot.rotationType] || App.CONFIG.ROTATION_TYPES.externo) : null;
      var rotSummaryHtml = activeRot
        ? '<span class="badge" style="background:' + activeRotMeta.bg + ';color:' + activeRotMeta.text + ';">Em curso: ' + App.escapeHtml(activeRot.title) + '</span>'
        : '<span style="color:var(--text-light);font-size:12px;">' + myRots.length + ' estágio(s)</span>';

      var evalSummaryHtml = '';
      if (myEvals.length > 0) {
        if (gradedEvals.length === 0) {
          evalSummaryHtml = '<br><small style="color:var(--text-muted);">Avaliações: ' + myEvals.length + (myEvals.length === 1 ? ' (Agendada)' : ' (Agendadas)') + '</small>';
        } else if (scheduledCount > 0) {
          evalSummaryHtml = '<br><small style="color:var(--text-muted);">Avaliações: ' + myEvals.length + ' · ' + scheduledCount + ' agendada(s) · Média ' + App.escapeHtml(avgScore) + '</small>';
        } else {
          evalSummaryHtml = '<br><small style="color:var(--text-muted);">Avaliações: ' + myEvals.length + ' (Média ' + App.escapeHtml(avgScore) + ')</small>';
        }
      }

      var idSummary = App.formatMemberIdentification ? App.formatMemberIdentification(m) : '';
      return (
        '<tr style="' + (m.active === false ? 'opacity:0.55;' : '') + '">' +
        '<td>' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.email || 'Sem email') + '</small>' +
        (idSummary ? '<br><small style="color:var(--text-muted);">' + App.escapeHtml(idSummary) + '</small>' : '') + '</td>' +
        '<td><span class="badge" style="background:' + cMeta.bg + ';color:' + cMeta.color + ';">' + App.escapeHtml(cMeta.short) + '</span><br><small style="color:var(--text-light);">Início: ' + App.escapeHtml(startLabel) + '</small></td>' +
        '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span><br><small style="color:var(--text-light);">' + App.escapeHtml(stayLabel) + '</small></td>' +
        '<td>' + App.escapeHtml(m.specialty || App.CONFIG.DEFAULT_SPECIALTY) + (m.originService ? '<br><small style="color:var(--text-light);">Origem: ' + App.escapeHtml(m.originService) + '</small>' : '') + '</td>' +
        '<td>' + (tutor ? App.renderMemberLink(tutor) : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td>' + rotSummaryHtml + evalSummaryHtml + '</td>' +
        '<td class="num">' + D.formatNumberPT(vac.usedDays) + ' / ' + vac.quota + 'd<br><small style="color:var(--primary);">Disp.: ' + D.formatNumberPT(vac.remainingDays) + 'd</small></td>' +
        '<td style="white-space:nowrap;">' +
        (canRot ? '<button type="button" class="btn btn-secondary btn-xs" data-add-rot-member="' + App.escapeHtml(m.id) + '">+ Estágio</button> ' : '') +
        (canEval ? '<button type="button" class="btn btn-secondary btn-xs" data-add-eval-member="' + App.escapeHtml(m.id) + '">+ Avaliação</button> ' : '') +
        (canEditM ? '<button type="button" class="btn btn-secondary btn-xs" data-edit-intern="' + App.escapeHtml(m.id) + '">Editar</button> ' : '') +
        (canEditM ? (m.id === user.id
          ? '<button type="button" class="btn btn-danger btn-xs" disabled>Remover</button>'
          : '<button type="button" class="btn btn-danger btn-xs" data-delete-intern="' + App.escapeHtml(m.id) + '">Remover</button>') : '') +
        (!canEditM && !canRot && !canEval ? '<span style="color:var(--text-light);font-size:12px;">Só consulta</span>' : '') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    function renderSortTh(key, label) {
      var active = ui.listSort && ui.listSort.key === key;
      var dir = active ? ui.listSort.dir : 'asc';
      var ind = active ? (dir === 'asc' ? '▲' : '▼') : '⇅';
      var ariaSort = active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
      return '<th class="sortable' + (active ? ' sorted' : '') + '" data-int-sort="' + key + '" tabindex="0" role="button" aria-sort="' + ariaSort + '">' + App.escapeHtml(label) + ' <span class="sort-ind">' + ind + '</span></th>';
    }

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Internos da Equipa (' + interns.length + ')</h3>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="int-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="int-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="int-export-pdf">Exportar PDF</button>' +
      (canManage ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-intern">+ Adicionar Interno</button>' : '') +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <select class="input-select" multiple data-ms="" id="int-flt-sector" aria-label="Filtrar por sector">' + sectorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="int-flt-cat" aria-label="Filtrar por tipologia">' + catOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="int-flt-startyear" aria-label="Filtrar por ano de início">' + startYearOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="int-flt-tutor" aria-label="Filtrar por orientador">' + tutorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="int-flt-status" aria-label="Filtrar por estado">' + statusOpts + '</select>' +
      '    <button type="button" class="btn btn-ghost btn-sm" id="int-flt-reset">Limpar</button>' +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr>' +
      renderSortTh('name', 'Interno / Email') +
      renderSortTh('category', 'Tipologia / Início Internato') +
      renderSortTh('sector', 'Sector / Permanência') +
      renderSortTh('specialty', 'Especialidade / Origem') +
      renderSortTh('tutor', 'Orientador') +
      '<th>Estágios / Avaliações</th><th class="num">Férias (' + year + ')</th><th>Ações</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="empty-state">Sem internos para os critérios selecionados.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  function renderRotationsTab() {
    var interns = App.Store.getInterns().sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var canCreateAny = interns.some(function (m) { return App.Store.Permissions.canManageRotation(m.id); });
    var rotations = getFilteredRotations();
    var customHolidays = App.Store.getState().settings.customHolidays || [];

    var sectorOpts = buildSectorOptions(getEffectiveSectorFilter(ui.rotFilters.sector));
    var internOpts = '<option value="ALL">Todos os Internos</option>' + interns.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + App.msSel(ui.rotFilters.memberId, m.id) + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.sector) + ')</option>';
    }).join('');
    var typeOpts = '<option value="ALL">Todos os Tipos</option>' +
      '<option value="externo"' + App.msSel(ui.rotFilters.rotationType, 'externo') + '>Estágio Externo (Calendários)</option>' +
      '<option value="interno"' + App.msSel(ui.rotFilters.rotationType, 'interno') + '>Estágio Interno</option>';

    var curY = D.parseISO(D.todayISO()).getFullYear();
    var yearOpts = '<option value="ALL">Todos os Anos</option>';
    for (var y = curY - 1; y <= curY + 3; y++) {
      yearOpts += '<option value="' + y + '"' + App.msSel(ui.rotFilters.year, String(y)) + '>' + y + '</option>';
    }

    var rows = rotations.map(function (r) {
      var m = App.Store.getMemberById(r.memberId);
      if (!m) return '';
      var rtMeta = App.CONFIG.ROTATION_TYPES[r.rotationType] || App.CONFIG.ROTATION_TYPES.externo;
      var calc = D.calculateAbsenceDays({ startDate: r.startDate, endDate: r.endDate, period: 'full' }, customHolidays);
      var canEdit = App.Store.Permissions.canManageRotation(r.memberId);

      return (
        '<tr>' +
        '<td>' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(App.getCategoryMeta(m.category).short) + (m.internStartDate ? ' · Início ' + D.formatDatePT(m.internStartDate) : '') + '</small></td>' +
        '<td>' + App.escapeHtml(m.sector) + '</td>' +
        '<td><strong>' + App.escapeHtml(r.title) + '</strong>' + (r.notes ? '<br><small style="color:var(--text-light);">' + App.escapeHtml(r.notes) + '</small>' : '') + '</td>' +
        '<td>' + App.escapeHtml(r.location || '—') + '</td>' +
        '<td>' + D.formatDatePT(r.startDate) + ' a ' + D.formatDatePT(r.endDate) + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(calc.workingDays) + 'd</strong></td>' +
        '<td><span class="badge" style="background:' + rtMeta.bg + ';color:' + rtMeta.text + ';">' + App.escapeHtml(rtMeta.short) + '</span>' +
        (r.rotationType === 'externo' ? '<br><small style="color:var(--text-light);">Sincronizado nos Calendários</small>' : '') + '</td>' +
        '<td style="white-space:nowrap;">' +
        (canEdit ? '<button type="button" class="btn btn-secondary btn-xs" data-edit-rot="' + App.escapeHtml(r.id) + '">Editar</button> <button type="button" class="btn btn-danger btn-xs" data-del-rot="' + App.escapeHtml(r.id) + '">Eliminar</button>' : '—') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Estágios &amp; Rotações (' + rotations.length + ')</h3>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="int-rot-export-ics" title="Exportar estágios filtrados para Outlook / Google Calendar (.ics)">Exportar .ICS</button>' +
      (canCreateAny ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-rotation">+ Novo Estágio / Rotação</button>' : '') +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <select class="input-select" multiple data-ms="" id="rot-flt-sector" aria-label="Filtrar estágios por sector">' + sectorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="rot-flt-member" aria-label="Filtrar estágios por interno">' + internOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="rot-flt-type" aria-label="Filtrar por tipo">' + typeOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="rot-flt-year" aria-label="Filtrar por ano">' + yearOpts + '</select>' +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Interno</th><th>Sector</th><th>Estágio / Rotação</th><th>Local / Serviço</th><th>Datas</th><th class="num">Dias Úteis</th><th>Tipo / Calendários</th><th>Ações</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="empty-state">Sem estágios registados para estes filtros.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  function renderEvaluationsTab() {
    var interns = App.Store.getInterns().sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var canCreateAny = interns.some(function (m) { return App.Store.Permissions.canManageEvaluation(m.id); });
    var evals = getFilteredEvaluations();
    var effEvalSector = getEffectiveSectorFilter(ui.evalFilters.sector);

    var sectorOpts = buildSectorOptions(effEvalSector);
    var internOpts = '<option value="ALL">Todos os Internos</option>' + interns.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + App.msSel(ui.evalFilters.memberId, m.id) + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(App.getCategoryMeta(m.category).short) + ')</option>';
    }).join('');
    var typeOpts = '<option value="ALL">Todos os Tipos</option>' + Object.keys(App.CONFIG.EVALUATION_TYPES).map(function (k) {
      var meta = App.CONFIG.EVALUATION_TYPES[k];
      return '<option value="' + k + '"' + App.msSel(ui.evalFilters.evaluationType, k) + '>' + App.escapeHtml(meta.label) + '</option>';
    }).join('');
    var resYearOpts = '<option value="ALL">Todos os Anos Internato</option>' + App.CONFIG.EVALUATION_YEARS.map(function (y) {
      return '<option value="' + App.escapeHtml(y) + '"' + App.msSel(ui.evalFilters.residencyYear, y) + '>' + App.escapeHtml(y) + '</option>';
    }).join('');

    var curY = D.parseISO(D.todayISO()).getFullYear();
    var civilYearOpts = '<option value="ALL">Todos os Anos Civis</option>';
    for (var y = curY - 3; y <= curY + 2; y++) {
      civilYearOpts += '<option value="' + y + '"' + App.msSel(ui.evalFilters.year, String(y)) + '>' + y + '</option>';
    }
    var evStatusOpts = '<option value="ALL"' + App.msSel(ui.evalFilters.status, 'ALL') + '>Todos os Estados</option>' +
      '<option value="scheduled"' + App.msSel(ui.evalFilters.status, 'scheduled') + '>Agendadas (sem nota)</option>' +
      '<option value="graded"' + App.msSel(ui.evalFilters.status, 'graded') + '>Classificadas</option>';

    function renderEvalRow(ev) {
      var m = App.Store.getMemberById(ev.memberId);
      if (!m) return '';
      var evMeta = App.CONFIG.EVALUATION_TYPES[ev.evaluationType] || App.CONFIG.EVALUATION_TYPES.estagio;
      var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean);
      var canEdit = App.Store.Permissions.canManageEvaluation(ev.memberId);
      var rot = ev.rotationId ? App.Store.getState().internRotations.find(function (r) { return r.id === ev.rotationId; }) : null;
      var desc = ev.subject || (rot ? rot.title : '');
      var conflicts = App.Store.getEvaluationConflicts(ev);
      var dateConflictBadge = '';
      if (conflicts.hasJuryConflict) {
        var juryTip = 'Júri em comum (' + conflicts.sharedJuryNames.join(', ') + ') no mesmo dia com: ' +
          conflicts.juryConflicts.map(function (c) { return c.internName; }).join(', ');
        dateConflictBadge = '<br><span class="badge" style="margin-top:3px;background:var(--danger-soft);color:var(--banner-danger-text);" data-tooltip="' + App.escapeHtml(juryTip) + '">Júri em comum</span>';
      } else if (conflicts.hasSameDay) {
        var sameDayTip = 'Outras avaliações em ' + D.formatDatePT(ev.evaluationDate) + ': ' +
          conflicts.sameDayEvaluations.map(function (c) { return c.internName; }).join(', ');
        dateConflictBadge = '<br><span class="badge" style="margin-top:3px;background:var(--warning-soft);color:var(--banner-warn-text);" data-tooltip="' + App.escapeHtml(sameDayTip) + '">+' + conflicts.sameDayEvaluations.length + ' neste dia</span>';
      }
      var hasScore = ev.score !== null && ev.score !== undefined && !isNaN(Number(ev.score));
      var scoreCell = hasScore
        ? '<strong style="font-size:14px;color:var(--primary);">' + App.escapeHtml(App.formatScorePT(ev.score)) + '</strong> <small style="color:var(--text-light);">/ 20</small>'
        : '<span class="badge" style="background:var(--warning-soft);color:var(--banner-warn-text);">Agendada</span>';

      return (
        '<tr>' +
        '<td>' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(App.getCategoryMeta(m.category).short) + ' · ' + App.escapeHtml(m.specialty || App.CONFIG.DEFAULT_SPECIALTY) + ' · ' + App.escapeHtml(m.sector) + '</small></td>' +
        '<td><span class="badge" style="background:' + evMeta.bg + ';color:' + evMeta.text + ';">' + App.escapeHtml(evMeta.label) + '</span>' +
        (desc ? '<br><small style="color:var(--text-muted);">' + App.escapeHtml(desc) + '</small>' : '') + '</td>' +
        '<td>' + (ev.residencyYear ? '<span class="badge badge-sector">' + App.escapeHtml(ev.residencyYear) + '</span>' : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td>' + D.formatDatePT(ev.evaluationDate) + dateConflictBadge + '</td>' +
        '<td>' + (jury.length ? jury.map(function (j, idx) { return '<div>' + (idx + 1) + '. ' + App.escapeHtml(j) + '</div>'; }).join('') : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td class="num">' + scoreCell + '</td>' +
        '<td style="white-space:nowrap;">' +
        (canEdit ? '<button type="button" class="btn btn-secondary btn-xs" data-edit-eval="' + App.escapeHtml(ev.id) + '">Editar</button> <button type="button" class="btn btn-danger btn-xs" data-del-eval="' + App.escapeHtml(ev.id) + '">Eliminar</button>' : '—') +
        '</td>' +
        '</tr>'
      );
    }

    var groupEvalBySector = App.Flt.isAll(effEvalSector) && App.Store.Permissions.getVisibleSectors().length > 1 && evals.length > 0;
    var rows = '';
    var toggleAllEvalBtn = '';
    if (groupEvalBySector) {
      var evalGroups = groupByConfiguredSector(evals, function (ev) {
        var m = App.Store.getMemberById(ev.memberId);
        return m ? m.sector : '';
      });
      var allEvalCollapsed = evalGroups.length > 0 && evalGroups.every(function (g) { return !!ui.evalCollapsed[g.sectorId]; });
      if (evalGroups.length > 0) {
        toggleAllEvalBtn = '<button type="button" class="btn btn-ghost btn-sm" id="ev-toggle-all" data-all-collapsed="' + (allEvalCollapsed ? '1' : '0') + '">' + (allEvalCollapsed ? 'Expandir todos' : 'Recolher todos') + '</button>';
      }
      rows = evalGroups.map(function (g) {
        var isCollapsed = !!ui.evalCollapsed[g.sectorId];
        var schedCount = 0;
        var gradedCount = 0;
        var sumScore = 0;
        g.items.forEach(function (ev) {
          if (ev.score !== null && ev.score !== undefined && !isNaN(Number(ev.score))) {
            gradedCount += 1;
            sumScore += Number(ev.score);
          } else {
            schedCount += 1;
          }
        });
        var metaParts = [g.items.length + (g.items.length === 1 ? ' avaliação' : ' avaliações')];
        if (schedCount > 0) metaParts.push('Agendadas: ' + schedCount);
        if (gradedCount > 0) metaParts.push('Classificadas: ' + gradedCount + ' (Média ' + App.formatScorePT(sumScore / gradedCount) + ' / 20)');
        var hdr = (
          '<tr class="sector-group-row" data-eval-toggle="' + App.escapeHtml(g.sectorId) + '" role="button" tabindex="0" aria-expanded="' + (!isCollapsed ? 'true' : 'false') + '">' +
          '  <td colspan="7">' +
          '    <span class="sector-group-chevron">' + (isCollapsed ? '▸' : '▾') + '</span> ' +
          '    <span class="badge" style="background:' + g.meta.bg + ';color:' + g.meta.color + ';">' + App.escapeHtml(g.meta.label) + '</span> ' +
          '    <span class="sector-group-meta">' + App.escapeHtml(metaParts.join(' · ')) + '</span>' +
          '  </td>' +
          '</tr>'
        );
        return hdr + (isCollapsed ? '' : g.items.map(renderEvalRow).join(''));
      }).join('');
    } else {
      rows = evals.map(renderEvalRow).join('');
    }

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <div><h3 class="card-title">Avaliações de Internos (' + evals.length + ')</h3><small style="color:var(--text-light);">IFE Medicina Interna: Anual e Estágio Externo (com ano de internato) · Restantes IFE e IFG: Estágio</small></div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="int-eval-export-ics" title="Exportar avaliações filtradas para Outlook / Google Calendar (.ics)">Exportar .ICS</button>' +
      (canCreateAny ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-evaluation">+ Nova Avaliação</button>' : '') +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-sector" aria-label="Filtrar avaliações por sector">' + sectorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-member" aria-label="Filtrar avaliações por interno">' + internOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-type" aria-label="Filtrar avaliações por tipo">' + typeOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-resyear" aria-label="Filtrar por ano do internato">' + resYearOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-year" aria-label="Filtrar por ano civil">' + civilYearOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="ev-flt-status" aria-label="Filtrar avaliações por estado">' + evStatusOpts + '</select>' +
      toggleAllEvalBtn +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Interno</th><th>Tipo / Designação</th><th>Ano Internato</th><th>Data</th><th>Júri (até 3)</th><th class="num">Classificação</th><th>Ações</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty-state">Sem avaliações registadas para estes filtros.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  // Sectores de coordenação/direcção só aparecem no cronograma se lá houver alguém.
  function isCoordSector(id) {
    var meta = (App.CONFIG.SECTORS || []).find(function (s) { return s.id === id; });
    return !!(meta && (meta.isCoordination || !meta.areaId));
  }

  function renderGanttTab() {
    var year = ui.ganttYear;
    var yearStart = year + '-01-01';
    var yearEnd = year + '-12-31';

    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var hasCoordIntern = App.Store.getInterns().some(function (m) {
      return m.active !== false && isCoordSector(m.sector);
    });
    if (!hasCoordIntern && isCoordSector(ui.ganttSector)) {
      ui.ganttSector = 'ALL';
    }
    var ganttSectors = visibleSectors.filter(function (s) {
      return App.AreaFilter.allows(ui.areaFilter, s.id) && !isCoordSector(s.id) || hasCoordIntern;
    });
    var effGanttSector = visibleSectors.length === 1 ? visibleSectors[0].id : ui.ganttSector;
    var sectorButtons = visibleSectors.length > 1
      ? '<button type="button" class="segmented-btn' + (effGanttSector === 'ALL' ? ' active' : '') + '" data-gantt-sector="ALL">Todos</button>' +
        ganttSectors.map(function (s) {
          return '<button type="button" class="segmented-btn' + (effGanttSector === s.id ? ' active' : '') + '" data-gantt-sector="' + App.escapeHtml(s.id) + '">' + App.escapeHtml(s.label) + '</button>';
        }).join('')
      : (visibleSectors[0] ? '<span class="badge" style="background:' + visibleSectors[0].bg + ';color:' + visibleSectors[0].color + ';">' + App.escapeHtml(visibleSectors[0].label) + '</span>' : '');

    var interns = App.Store.getInterns().filter(function (m) {
      if (m.active === false) return false;
      if (!App.Flt.match(effGanttSector, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      if (!App.Flt.match(ui.filters.category, m.category)) return false;
      return App.Store.isMemberActiveInRange(m, yearStart, yearEnd);
    }).sort(function (a, b) {
      var sCmp = a.sector.localeCompare(b.sector, 'pt');
      return sCmp !== 0 ? sCmp : App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    var rotations = getVisibleRotations().filter(function (r) {
      return r.endDate >= yearStart && r.startDate <= yearEnd;
    });

    var monthHeaders = D.MONTH_SHORT.map(function (m) { return '<th>' + m + '</th>'; }).join('');
    var monthlyIFE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var monthlyIFG = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    function renderGanttInternRow(m, secMonthly) {
      var myRots = rotations.filter(function (r) { return r.memberId === m.id; });
      var cMeta = App.getCategoryMeta(m.category);
      var cells = [];

      for (var mo = 0; mo < 12; mo++) {
        var mStart = year + '-' + D.pad2(mo + 1) + '-01';
        var mEnd = year + '-' + D.pad2(mo + 1) + '-' + D.pad2(D.daysInMonth(year, mo));
        var inStay = App.Store.isMemberActiveInRange(m, mStart, mEnd);
        var inRots = myRots.filter(function (r) { return r.endDate >= mStart && r.startDate <= mEnd; });

        if (inStay) {
          if (m.category === 'Interno Formação Específica') monthlyIFE[mo] += 1;
          else if (m.category === 'Interno Formação Geral') monthlyIFG[mo] += 1;
          if (secMonthly) secMonthly[mo] += 1;
        }

        var stayBar = inStay ? '<div class="intern-stay-bar" title="Permanência no sector"></div>' : '';
        var rotChips = inRots.map(function (r) {
          var cls = r.rotationType === 'externo' ? 'intern-rot-ext' : 'intern-rot-int';
          return '<div class="intern-rot-chip ' + cls + '" data-edit-rot="' + App.escapeHtml(r.id) + '" title="' + App.escapeHtml(r.title + ' (' + D.formatDatePT(r.startDate) + ' a ' + D.formatDatePT(r.endDate) + ')') + '">' + App.escapeHtml(r.title) + '</div>';
        }).join('');

        cells.push('<td class="intern-gantt-cell"><div class="intern-gantt-stack">' + stayBar + rotChips + '</div></td>');
      }

      return (
        '<tr>' +
        '<td class="col-person">' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(cMeta.short) + (m.internStartDate ? ' · Início ' + D.formatDatePT(m.internStartDate) : '') + '</small></td>' +
        cells.join('') +
        '</tr>'
      );
    }

    var groupGanttBySector = effGanttSector === 'ALL' && visibleSectors.length > 1 && interns.length > 0;
    var rowsHtml = '';
    var toggleAllGanttBtn = '';
    if (groupGanttBySector) {
      var ganttGroups = groupByConfiguredSector(interns, function (m) { return m.sector; });
      var allGanttCollapsed = ganttGroups.length > 0 && ganttGroups.every(function (g) { return !!ui.ganttCollapsed[g.sectorId]; });
      if (ganttGroups.length > 0) {
        toggleAllGanttBtn = '<button type="button" class="btn btn-ghost btn-sm" id="int-gantt-toggle-all" data-all-collapsed="' + (allGanttCollapsed ? '1' : '0') + '">' + (allGanttCollapsed ? 'Expandir todos' : 'Recolher todos') + '</button>';
      }
      rowsHtml = ganttGroups.map(function (g) {
        var isCollapsed = !!ui.ganttCollapsed[g.sectorId];
        var secMonthly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        var secIFE = g.items.filter(function (m) { return m.category === 'Interno Formação Específica'; }).length;
        var secIFG = g.items.filter(function (m) { return m.category === 'Interno Formação Geral'; }).length;
        var innerRows = g.items.map(function (m) {
          return renderGanttInternRow(m, secMonthly);
        }).join('');
        var countLabel = g.items.length + (g.items.length === 1 ? ' interno' : ' internos');
        var hdr = (
          '<tr class="sector-group-row" data-gantt-toggle="' + App.escapeHtml(g.sectorId) + '" role="button" tabindex="0" aria-expanded="' + (!isCollapsed ? 'true' : 'false') + '">' +
          '<td class="col-person">' +
          '  <span class="sector-group-chevron">' + (isCollapsed ? '▸' : '▾') + '</span> ' +
          '  <span class="badge" style="background:' + g.meta.bg + ';color:' + g.meta.color + ';">' + App.escapeHtml(g.meta.label) + '</span>' +
          '  <br><small class="sector-group-meta">' + App.escapeHtml(countLabel + ' · IFE: ' + secIFE + ' · IFG: ' + secIFG) + '</small>' +
          '</td>' +
          secMonthly.map(function (v) { return '<td style="text-align:center;">' + v + '</td>'; }).join('') +
          '</tr>'
        );
        return hdr + (isCollapsed ? '' : innerRows);
      }).join('');
    } else {
      rowsHtml = interns.map(function (m) {
        return renderGanttInternRow(m, null);
      }).join('');
    }

    var footerIFE = '<tr><td class="col-person"><strong>IFE no serviço</strong></td>' + monthlyIFE.map(function (v) { return '<td style="text-align:center;">' + v + '</td>'; }).join('') + '</tr>';
    var footerIFG = '<tr><td class="col-person"><strong>IFG no serviço</strong></td>' + monthlyIFG.map(function (v) { return '<td style="text-align:center;">' + v + '</td>'; }).join('') + '</tr>';
    var footerTot = '<tr style="background:var(--surface-alt);font-weight:700;"><td class="col-person">Total Internos</td>' + monthlyIFE.map(function (v, idx) { return '<td style="text-align:center;">' + (v + monthlyIFG[idx]) + '</td>'; }).join('') + '</tr>';

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '      <h3 class="card-title">Mapa Temporal de Internos (' + year + ')</h3>' +
      '      <button type="button" class="btn btn-secondary btn-xs" id="int-gantt-prev">◀</button>' +
      '      <button type="button" class="btn btn-secondary btn-xs" id="int-gantt-next">▶</button>' +
      '    </div>' +
      '    <div class="legend-bar">' +
      '      <span class="legend-item"><span class="dot" style="background:var(--primary)"></span> Permanência no Sector</span>' +
      '      <span class="legend-item"><span class="dot" style="background:#d97706"></span> Estágio Externo</span>' +
      '      <span class="legend-item"><span class="dot" style="background:#0284c7"></span> Estágio Interno</span>' +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <span style="font-size:12px;font-weight:600;color:var(--text-muted);">Sector:</span>' +
      (visibleSectors.length > 1
        ? '<div class="segmented" role="group" aria-label="Filtrar Mapa Temporal por Sector">' + sectorButtons + '</div>'
        : sectorButtons) +
      toggleAllGanttBtn +
      '  </div>' +
      '  <div class="gantt-wrap"><table class="gantt-table"><thead><tr><th class="col-person">Interno</th>' + monthHeaders + '</tr></thead>' +
      '  <tbody>' + (rowsHtml || '<tr><td colspan="13" class="empty-state">Sem internos ativos para este ano.</td></tr>') + '</tbody>' +
      '  <tfoot>' + footerIFE + footerIFG + footerTot + '</tfoot>' +
      '  </table></div>' +
      '</div>'
    );
  }

  function render() {
    var tabs = [
      { id: 'lista', label: 'Lista de Internos' },
      { id: 'estagios', label: 'Estágios & Rotações' },
      { id: 'avaliacoes', label: 'Avaliações' },
      { id: 'mapa', label: 'Mapa Temporal (Gantt)' }
    ];
    // (v2.14.0) O Membro Plus não vê as avaliações.
    if (!App.Store.Permissions.canViewEvaluations()) {
      tabs = tabs.filter(function (t) { return t.id !== 'avaliacoes'; });
      if (ui.subTab === 'avaliacoes') ui.subTab = 'lista';
    }

    var tabBar = (
      '<div class="toolbar-card no-print">' +
      '  <div class="toolbar-row">' +
      '    <div class="segmented">' +
      tabs.map(function (t) {
        return '<button type="button" class="segmented-btn' + (ui.subTab === t.id ? ' active' : '') + '" data-int-tab="' + t.id + '">' + t.label + '</button>';
      }).join('') +
      '    </div>' +
      '    ' + App.renderSearchBox('int-search', ui.search, 'Pesquisar interno (nome ou n.º)') +
      '    <span style="font-size:12px;color:var(--text-light);">Sincronização bidirecional: Internos ↔ Equipa · Estágios Externos ↔ Calendários</span>' +
      '  </div>' +
      '</div>'
    );

    var body = '';
    if (ui.subTab === 'lista') body = renderInternsListTab();
    else if (ui.subTab === 'estagios') body = renderRotationsTab();
    else if (ui.subTab === 'avaliacoes') body = renderEvaluationsTab();
    else body = renderGanttTab();

    var alertHtml = '';
    if (ui.lastEvalAlert) {
      var alertCls = ui.lastEvalAlert.level === 'danger' ? 'banner-danger' : 'banner-warning';
      alertHtml = (
        '<div id="ev-conflict-banner" class="banner ' + alertCls + ' no-print">' +
        '  <div><strong>' + App.escapeHtml(ui.lastEvalAlert.title) + '</strong><div style="margin-top:2px;">' + App.escapeHtml(ui.lastEvalAlert.message) + '</div></div>' +
        '  <button type="button" class="icon-btn" id="ev-alert-dismiss" aria-label="Dispensar alerta" title="Dispensar">✕</button>' +
        '</div>'
      );
    }

    var areaHtml = App.AreaFilter.render(ui.areaFilter, 'int');
    if (areaHtml) areaHtml = '<div class="toolbar-card no-print">' + areaHtml + '</div>';
    return '<div class="stack-md">' + areaHtml + renderKPIs() + tabBar + alertHtml + body + '</div>';
  }

  var lastRerender = null;

  function setEvalAlert(alertObj) {
    var hadAlert = !!ui.lastEvalAlert;
    ui.lastEvalAlert = alertObj || null;
    if ((hadAlert || ui.lastEvalAlert) && typeof lastRerender === 'function') {
      lastRerender();
    }
  }

  function bind(container, rerender) {
    lastRerender = rerender;
    App.AreaFilter.bind(container, ui.areaFilter, 'int', rerender);
    App.bindSearchBox(container, 'int-search', function (v) { ui.search = v; rerender(); });
    var dismissBtn = container.querySelector('#ev-alert-dismiss');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        ui.lastEvalAlert = null;
        rerender();
      });
    }
    container.querySelectorAll('[data-int-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.subTab = btn.getAttribute('data-int-tab');
        rerender();
      });
    });

    var fltSec = container.querySelector('#int-flt-sector');
    var fltCat = container.querySelector('#int-flt-cat');
    var fltSY = container.querySelector('#int-flt-startyear');
    var fltTutor = container.querySelector('#int-flt-tutor');
    var fltStatus = container.querySelector('#int-flt-status');
    var fltReset = container.querySelector('#int-flt-reset');
    if (fltSec) fltSec.addEventListener('change', function () { ui.filters.sector = App.readFilter(fltSec); rerender(); });
    if (fltCat) fltCat.addEventListener('change', function () { ui.filters.category = App.readFilter(fltCat); rerender(); });
    if (fltSY) fltSY.addEventListener('change', function () { ui.filters.startYear = App.readFilter(fltSY); rerender(); });
    if (fltTutor) fltTutor.addEventListener('change', function () { ui.filters.tutorId = App.readFilter(fltTutor); rerender(); });
    if (fltStatus) fltStatus.addEventListener('change', function () { ui.filters.status = App.readFilter(fltStatus); rerender(); });
    if (fltReset) fltReset.addEventListener('click', function () {
      ui.search = '';
      ui.filters = { sector: 'ALL', category: 'ALL', startYear: 'ALL', tutorId: 'ALL', status: 'active' };
      rerender();
    });

    container.querySelectorAll('[data-int-sort]').forEach(function (th) {
      function toggleSort() {
        var key = th.getAttribute('data-int-sort');
        if (!key) return;
        if (ui.listSort && ui.listSort.key === key) {
          ui.listSort.dir = ui.listSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
          ui.listSort = { key: key, dir: 'asc' };
        }
        rerender();
      }
      th.addEventListener('click', toggleSort);
      th.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleSort();
        }
      });
    });

    var addInternBtn = container.querySelector('#btn-add-intern');
    if (addInternBtn) addInternBtn.addEventListener('click', function () { App.Modals.openInternModal(null); });

    container.querySelectorAll('[data-edit-intern]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openInternModal(btn.getAttribute('data-edit-intern'));
      });
    });

    container.querySelectorAll('[data-delete-intern]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-delete-intern');
        var member = App.Store.getMemberById(id);
        if (!member) return;
        var rotsCount = getVisibleRotations().filter(function (r) { return r.memberId === id; }).length;
        var msg = 'Tem a certeza que pretende remover "' + App.formatMemberName(member) + '" da equipa e da lista de Internos?' +
          (rotsCount > 0 ? '\n\nSerão também eliminados ' + rotsCount + ' estágio(s) e ausências associadas.' : '');
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Remover interno',
          message: msg,
          confirmLabel: 'Remover',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteMember(id);
          App.UI.toast('Interno removido.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-add-rot-member]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openRotationModal({ memberId: btn.getAttribute('data-add-rot-member') });
      });
    });

    container.querySelectorAll('[data-add-eval-member]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openEvaluationModal({ memberId: btn.getAttribute('data-add-eval-member') });
      });
    });

    var addRotBtn = container.querySelector('#btn-add-rotation');
    if (addRotBtn) addRotBtn.addEventListener('click', function () { App.Modals.openRotationModal({}); });

    container.querySelectorAll('[data-edit-rot]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.Modals.openRotationModal({ rotationId: el.getAttribute('data-edit-rot') });
      });
    });

    container.querySelectorAll('[data-del-rot]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Eliminar estágio',
          message: 'Eliminar este estágio? Se for Estágio Externo, a ausência associada nos Calendários também será removida.',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteInternRotation(btn.getAttribute('data-del-rot'));
          App.UI.toast('Estágio eliminado.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var addEvalBtn = container.querySelector('#btn-add-evaluation');
    if (addEvalBtn) addEvalBtn.addEventListener('click', function () { App.Modals.openEvaluationModal({}); });

    container.querySelectorAll('[data-edit-eval]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openEvaluationModal({ evaluationId: btn.getAttribute('data-edit-eval') });
      });
    });

    container.querySelectorAll('[data-del-eval]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Eliminar avaliação',
          message: 'Tem a certeza que pretende eliminar esta avaliação?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteInternEvaluation(btn.getAttribute('data-del-eval'));
          App.UI.toast('Avaliação eliminada.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var rSec = container.querySelector('#rot-flt-sector');
    var rMem = container.querySelector('#rot-flt-member');
    var rTyp = container.querySelector('#rot-flt-type');
    var rYr = container.querySelector('#rot-flt-year');
    if (rSec) rSec.addEventListener('change', function () { ui.rotFilters.sector = App.readFilter(rSec); rerender(); });
    if (rMem) rMem.addEventListener('change', function () { ui.rotFilters.memberId = App.readFilter(rMem); rerender(); });
    if (rTyp) rTyp.addEventListener('change', function () { ui.rotFilters.rotationType = App.readFilter(rTyp); rerender(); });
    if (rYr) rYr.addEventListener('change', function () { ui.rotFilters.year = App.readFilter(rYr); rerender(); });

    var eSec = container.querySelector('#ev-flt-sector');
    var eMem = container.querySelector('#ev-flt-member');
    var eTyp = container.querySelector('#ev-flt-type');
    var eResYr = container.querySelector('#ev-flt-resyear');
    var eYr = container.querySelector('#ev-flt-year');
    var eSt = container.querySelector('#ev-flt-status');
    if (eSec) eSec.addEventListener('change', function () { ui.evalFilters.sector = App.readFilter(eSec); rerender(); });
    if (eMem) eMem.addEventListener('change', function () { ui.evalFilters.memberId = App.readFilter(eMem); rerender(); });
    if (eTyp) eTyp.addEventListener('change', function () { ui.evalFilters.evaluationType = App.readFilter(eTyp); rerender(); });
    if (eResYr) eResYr.addEventListener('change', function () { ui.evalFilters.residencyYear = App.readFilter(eResYr); rerender(); });
    if (eYr) eYr.addEventListener('change', function () { ui.evalFilters.year = App.readFilter(eYr); rerender(); });
    if (eSt) eSt.addEventListener('change', function () { ui.evalFilters.status = App.readFilter(eSt); rerender(); });

    container.querySelectorAll('[data-eval-toggle]').forEach(function (row) {
      function toggleEvalGroup() {
        var sec = row.getAttribute('data-eval-toggle');
        if (!sec) return;
        ui.evalCollapsed[sec] = !ui.evalCollapsed[sec];
        rerender();
      }
      row.addEventListener('click', toggleEvalGroup);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleEvalGroup();
        }
      });
    });

    var evToggleAll = container.querySelector('#ev-toggle-all');
    if (evToggleAll) {
      evToggleAll.addEventListener('click', function () {
        var expandAll = evToggleAll.getAttribute('data-all-collapsed') === '1';
        container.querySelectorAll('[data-eval-toggle]').forEach(function (row) {
          ui.evalCollapsed[row.getAttribute('data-eval-toggle')] = !expandAll;
        });
        rerender();
      });
    }

    var gPrev = container.querySelector('#int-gantt-prev');
    var gNext = container.querySelector('#int-gantt-next');
    if (gPrev) gPrev.addEventListener('click', function () { ui.ganttYear -= 1; rerender(); });
    if (gNext) gNext.addEventListener('click', function () { ui.ganttYear += 1; rerender(); });
    container.querySelectorAll('[data-gantt-sector]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.ganttSector = btn.getAttribute('data-gantt-sector') || 'ALL';
        rerender();
      });
    });

    container.querySelectorAll('[data-gantt-toggle]').forEach(function (row) {
      function toggleGanttGroup() {
        var sec = row.getAttribute('data-gantt-toggle');
        if (!sec) return;
        ui.ganttCollapsed[sec] = !ui.ganttCollapsed[sec];
        rerender();
      }
      row.addEventListener('click', toggleGanttGroup);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleGanttGroup();
        }
      });
    });

    var gToggleAll = container.querySelector('#int-gantt-toggle-all');
    if (gToggleAll) {
      gToggleAll.addEventListener('click', function () {
        var expandAll = gToggleAll.getAttribute('data-all-collapsed') === '1';
        container.querySelectorAll('[data-gantt-toggle]').forEach(function (row) {
          ui.ganttCollapsed[row.getAttribute('data-gantt-toggle')] = !expandAll;
        });
        rerender();
      });
    }

    var expCsv = container.querySelector('#int-export-csv');
    if (expCsv) {
      expCsv.addEventListener('click', function () {
        var year = D.parseISO(D.todayISO()).getFullYear();
        var list = getFilteredInterns(ui.filters);
        var headers = ['Nome', 'Email', 'Nº Mecanográfico', 'Nº OM', 'Tipologia', 'Data Início Internato', 'Sector', 'Especialidade', 'Origem', 'Orientador', 'Permanência Início', 'Permanência Fim', 'Férias Gozadas', 'Plafond', 'Notas Formação'];
        var rows = list.map(function (m) {
          var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
          var vac = App.Store.getMemberVacationBalance(m.id, year);
          return [
            App.formatMemberName(m),
            m.email || '',
            m.mecanografico || '',
            m.omNumber || '',
            m.category,
            m.internStartDate ? D.formatDatePT(m.internStartDate) : '',
            m.sector,
            m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
            m.originService || '',
            tutor ? App.formatMemberName(tutor) : '',
            m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
            m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
            D.formatNumberPT(vac.usedDays),
            vac.quota,
            m.trainingNotes || ''
          ];
        });
        App.Store.exportCSV('internos_' + D.todayISO() + '.csv', headers, rows);
        App.UI.toast('Lista de internos exportada para CSV.', 'success');
      });
    }

    var expXlsx = container.querySelector('#int-export-xlsx');
    if (expXlsx) {
      expXlsx.addEventListener('click', async function () {
        try {
          var year = D.parseISO(D.todayISO()).getFullYear();
          await App.XlsxExport.exportInternsXLSX(getFilteredInterns(ui.filters), getVisibleRotations(), getVisibleEvaluations(), formatFiltersSummary(), year);
          App.UI.toast('Relatório de internos exportado para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var expPdf = container.querySelector('#int-export-pdf');
    if (expPdf) {
      expPdf.addEventListener('click', function () {
        try {
          var year = D.parseISO(D.todayISO()).getFullYear();
          var runInt = function () { App.PdfExport.exportInternsPDF(getFilteredInterns(ui.filters), getVisibleRotations(), getVisibleEvaluations(), formatFiltersSummary(), year); };
          if (App.PdfDialog) {
            App.PdfDialog.run({ key: 'internos', title: 'PDF — Internos', sections: [
              { id: 'resumo', label: 'Resumo' },
              { id: 'lista', label: 'Lista nominal de internos' },
              { id: 'estagios', label: 'Estágios e rotações' },
              { id: 'avaliacoes', label: 'Avaliações' }
            ] }, runInt);
            return;
          }
          runInt();
          App.UI.toast('PDF de internos gerado com sucesso.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
        }
      });
    }

    var rotIcsBtn = container.querySelector('#int-rot-export-ics');
    if (rotIcsBtn) {
      rotIcsBtn.addEventListener('click', function () {
        try {
          var rots = getFilteredRotations();
          if (rots.length === 0) {
            App.UI.toast('Sem estágios filtrados para exportar.', 'warning');
            return;
          }
          App.IcsExport.exportInternEventsICS(rots, [], 'estagios_internos_' + D.todayISO() + '.ics', 'Estágios de Internos');
          App.UI.toast('Estágios exportados para .ICS (' + rots.length + ').', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar .ICS: ' + err.message, 'error');
        }
      });
    }

    var evalIcsBtn = container.querySelector('#int-eval-export-ics');
    if (evalIcsBtn) {
      evalIcsBtn.addEventListener('click', function () {
        try {
          var evs = getFilteredEvaluations();
          if (evs.length === 0) {
            App.UI.toast('Sem avaliações filtradas para exportar.', 'warning');
            return;
          }
          App.IcsExport.exportInternEventsICS([], evs, 'avaliacoes_internos_' + D.todayISO() + '.ics', 'Avaliações de Internos');
          App.UI.toast('Avaliações exportadas para .ICS (' + evs.length + ').', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar .ICS: ' + err.message, 'error');
        }
      });
    }
  }

  App.Views = App.Views || {};
  App.Views.Interns = {
    render: render,
    bind: bind,
    setEvalAlert: setEvalAlert,
    setSubTab: function (tab) {
      if (tab === 'lista' || tab === 'estagios' || tab === 'avaliacoes' || tab === 'mapa') {
        ui.subTab = tab;
      }
    }
  };
})(window);
