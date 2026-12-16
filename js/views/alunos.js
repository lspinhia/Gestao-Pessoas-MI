(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var ui = {
    subTab: 'lista', // 'lista' | 'avaliacoes' | 'mapa'
    ganttYear: D.parseISO(D.todayISO()).getFullYear(),
    ganttSector: 'ALL',
    search: '',
    areaFilter: App.AreaFilter.create('alunos'),
    listSort: { key: 'name', dir: 'asc' },
    ganttCollapsed: {},
    evalCollapsed: {},
    lastEvalAlert: null,
    filters: {
      sector: 'ALL',
      school: 'ALL',
      curricularYear: 'ALL',
      tutorId: 'ALL',
      status: 'active' // 'active' | 'ALL' | 'inactive'
    },
    evalFilters: {
      sector: 'ALL',
      memberId: 'ALL',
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

  function getStudentSortValue(m, key) {
    if (key === 'school') {
      return ((m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) + ' ' + (m.curricularYear || '')).trim();
    }
    if (key === 'sector') return m.sector || '';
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

  function getFilteredStudents(flt) {
    flt = flt || ui.filters;
    var sortKey = (ui.listSort && ui.listSort.key) || 'name';
    var sortDir = (ui.listSort && ui.listSort.dir) === 'desc' ? 'desc' : 'asc';
    return App.Store.getStudents().filter(function (m) {
      if (!App.Flt.match(flt.sector, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      var sc = (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim();
      if (!App.Flt.match(flt.school, sc)) return false;
      var cy = (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();
      if (!App.Flt.match(flt.curricularYear, cy)) return false;
      if (!App.Flt.match(flt.tutorId, (m.tutorId || ''))) return false;
      if (!App.Flt.matchActive(flt.status, m)) return false;
      return true;
    }).sort(function (a, b) {
      var va = getStudentSortValue(a, sortKey);
      var vb = getStudentSortValue(b, sortKey);
      if (sortKey === 'tutor' && (!va || !vb) && va !== vb) {
        return va ? -1 : 1;
      }
      var cmp = va.localeCompare(vb, 'pt');
      if (cmp !== 0) return sortDir === 'desc' ? -cmp : cmp;
      var nameCmp = (a.name || App.formatMemberName(a)).localeCompare((b.name || App.formatMemberName(b)), 'pt');
      return sortDir === 'desc' && sortKey === 'name' ? -nameCmp : nameCmp;
    });
  }

  function getVisibleEvaluations() {
    var state = App.Store.getState();
    var visibleIds = {};
    App.Store.getStudents().forEach(function (m) { visibleIds[m.id] = m; });
    return (state.studentEvaluations || []).filter(function (ev) {
      return !!visibleIds[ev.memberId];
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
      if (!App.Flt.isAll(flt.year) && (!ev.evaluationDate || !App.Flt.match(flt.year, ev.evaluationDate.slice(0, 4)))) return false;
      if (!App.Flt.matchEvalStatus(flt.status, ev)) return false;
      return true;
    }).sort(function (a, b) {
      return b.evaluationDate.localeCompare(a.evaluationDate);
    });
  }

  function formatFiltersSummary() {
    var effSec = getEffectiveSectorFilter(ui.filters.sector);
    var parts = [
      'Sector: ' + App.Flt.label(effSec, 'Todos'),
      'Faculdade: ' + App.Flt.label(ui.filters.school, 'Todas'),
      'Ano Curricular: ' + App.Flt.label(ui.filters.curricularYear, 'Todos'),
      'Estado: ' + App.statusFilterLabel(ui.filters.status)
    ];
    return parts.join('  |  ');
  }

  function renderKPIs() {
    var today = D.todayISO();
    var in30Days = D.addDaysISO(today, 30);
    var allStudents = App.Store.getStudents().filter(function (m) { return m.active !== false && App.AreaFilter.allows(ui.areaFilter, m.sector); });
    var fmulCount = allStudents.filter(function (m) {
      return ((m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim()) === 'FMUL';
    }).length;
    var otherSchoolCount = allStudents.length - fmulCount;

    var activeToday = allStudents.filter(function (m) {
      return App.Store.isMemberActiveOnDate(m, today);
    });
    var todayAbsences = App.Store.getAbsencesOnDay(today, { includePending: false });
    var absentTodayIds = {};
    todayAbsences.forEach(function (a) {
      if (a.period === 'full') absentTodayIds[a.memberId] = true;
    });
    var presentTodayCount = activeToday.filter(function (m) { return !absentTodayIds[m.id]; }).length;

    var allEvals = getVisibleEvaluations();
    var scheduledCount = 0;
    var gradedCount = 0;
    var sumScore = 0;
    allEvals.forEach(function (ev) {
      if (ev.score !== null && ev.score !== undefined && !isNaN(Number(ev.score))) {
        gradedCount += 1;
        sumScore += Number(ev.score);
      } else {
        scheduledCount += 1;
      }
    });
    var evalSub = gradedCount > 0
      ? ('Total: ' + allEvals.length + ' · Média ' + App.formatScorePT(sumScore / gradedCount) + ' / 20')
      : ('Total registado: ' + allEvals.length);

    var moves30 = allStudents.filter(function (m) {
      var startsSoon = m.stayStartDate && m.stayStartDate >= today && m.stayStartDate <= in30Days;
      var endsSoon = m.stayEndDate && m.stayEndDate >= today && m.stayEndDate <= in30Days;
      return startsSoon || endsSoon;
    }).length;

    return (
      '<div class="grid-4">' +
      '  <div class="kpi-card"><div class="kpi-label">Alunos Visíveis (Ativos)</div><div class="kpi-value">' + allStudents.length + '</div><div class="kpi-sub">FMUL: ' + fmulCount + ' · Outras: ' + otherSchoolCount + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Presentes Hoje</div><div class="kpi-value" style="color:var(--primary);">' + presentTodayCount + ' <span style="font-size:15px;font-weight:500;color:var(--text-light);">/ ' + activeToday.length + '</span></div><div class="kpi-sub">Dentro do período de permanência</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Avaliações Agendadas</div><div class="kpi-value" style="color:var(--warning);">' + scheduledCount + '</div><div class="kpi-sub">' + App.escapeHtml(evalSub) + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Entradas / Saídas (30d)</div><div class="kpi-value">' + moves30 + '</div><div class="kpi-sub">Inícios ou fins de permanência</div></div>' +
      '</div>'
    );
  }

  // (v2.14.0) Membro Plus: só o nome e a identificação dos alunos da sua enfermaria.
  function renderLimitedStudentsList() {
    var effSector = getEffectiveSectorFilter(ui.filters.sector);
    var students = getFilteredStudents(Object.assign({}, ui.filters, { sector: effSector }));
    var rows = students.map(function (m) {
      var sMeta = App.getSectorMeta(m.sector);
      var idParts = [];
      if (m.medicalSchool) idParts.push(m.medicalSchool);
      if (m.studentNumber) idParts.push('Nº ' + m.studentNumber);
      return '<tr><td><strong>' + App.escapeHtml(App.formatMemberName(m)) + '</strong></td>' +
        '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span></td>' +
        '<td>' + (idParts.length ? App.escapeHtml(idParts.join(' · ')) : '<span style="color:var(--text-light);">—</span>') + '</td></tr>';
    }).join('');
    return '<div class="card"><div class="card-header"><h3 class="card-title">Alunos da Enfermaria (' + students.length + ')</h3></div>' +
      '<div class="banner banner-info" style="margin-bottom:10px;"><div><strong>Perfil Membro Plus:</strong> vê os nomes e a identificação dos alunos da sua enfermaria; as avaliações e os restantes dados não estão disponíveis.</div></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Aluno</th><th>Enfermaria</th><th>Identificação</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="empty-state">Sem alunos na sua enfermaria.</td></tr>') +
      '</tbody></table></div></div>';
  }

  function renderStudentsListTab() {
    if (App.Store.Permissions.isLimitedViewer()) return renderLimitedStudentsList();
    var canManage = App.Store.Permissions.canManageStudents();
    var user = App.Store.getCurrentUser();
    var effSector = getEffectiveSectorFilter(ui.filters.sector);
    var students = getFilteredStudents(Object.assign({}, ui.filters, { sector: effSector }));
    var allEvaluations = getVisibleEvaluations();

    var tutors = App.Store.getActiveMembers().filter(function (m) {
      return App.isStudentTutorEligible(m);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    var schoolsMap = {};
    schoolsMap[App.CONFIG.DEFAULT_MEDICAL_SCHOOL] = true;
    App.Store.getStudents().forEach(function (m) {
      var sc = (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim();
      if (sc) schoolsMap[sc] = true;
    });
    var schoolList = Object.keys(schoolsMap).sort(function (a, b) { return a.localeCompare(b, 'pt'); });

    var yearsMap = {};
    (App.CONFIG.STUDENT_CURRICULAR_YEARS || []).forEach(function (y) { yearsMap[y] = true; });
    App.Store.getStudents().forEach(function (m) {
      var cy = (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();
      if (cy) yearsMap[cy] = true;
    });
    var yearList = Object.keys(yearsMap);

    var sectorOpts = buildSectorOptions(effSector);
    var schoolOpts = '<option value="ALL">Todas as Faculdades</option>' + schoolList.map(function (sc) {
      return '<option value="' + App.escapeHtml(sc) + '"' + App.msSel(ui.filters.school, sc) + '>' + App.escapeHtml(sc) + '</option>';
    }).join('');
    var curYearOpts = '<option value="ALL">Todos os Anos</option>' + yearList.map(function (yr) {
      return '<option value="' + App.escapeHtml(yr) + '"' + App.msSel(ui.filters.curricularYear, yr) + '>' + App.escapeHtml(yr) + '</option>';
    }).join('');
    var tutorOpts = '<option value="ALL">Todos os Tutores</option>' + tutors.map(function (t) {
      return '<option value="' + App.escapeHtml(t.id) + '"' + App.msSel(ui.filters.tutorId, t.id) + '>' + App.escapeHtml(App.formatMemberName(t)) + ' (' + App.escapeHtml(App.getCategoryMeta(t.category).short) + ')</option>';
    }).join('');
    var statusOpts = '<option value="active"' + App.msSel(ui.filters.status, 'active') + '>Ativos</option>' +
      '<option value="ALL"' + App.msSel(ui.filters.status, 'ALL') + '>Todos</option>' +
      '<option value="inactive"' + App.msSel(ui.filters.status, 'inactive') + '>Inativos</option>';

    var rows = students.map(function (m) {
      var sMeta = App.getSectorMeta(m.sector);
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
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
      var schoolTxt = (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim();
      var yearTxt = (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();
      var canEval = App.Store.Permissions.canManageStudentEvaluation(m.id);
      var canEditM = canManage && App.Store.Permissions.canManageMember(m);

      var evalSummaryHtml = '<span style="color:var(--text-light);font-size:12px;">Sem avaliações</span>';
      if (myEvals.length > 0) {
        if (gradedEvals.length === 0) {
          evalSummaryHtml = '<span class="badge" style="background:var(--warning-soft);color:var(--banner-warn-text);">' + myEvals.length + (myEvals.length === 1 ? ' agendada' : ' agendadas') + '</span>';
        } else if (scheduledCount > 0) {
          evalSummaryHtml = '<strong>' + myEvals.length + '</strong> <small style="color:var(--text-muted);">(' + scheduledCount + ' agendada(s) · Média ' + App.escapeHtml(avgScore) + ')</small>';
        } else {
          evalSummaryHtml = '<strong>' + myEvals.length + '</strong> <small style="color:var(--text-muted);">(Média ' + App.escapeHtml(avgScore) + ' / 20)</small>';
        }
      }

      var subMeta = [];
      if (m.studentNumber) subMeta.push('Nº ' + m.studentNumber);
      if (m.email) subMeta.push(m.email);

      return (
        '<tr style="' + (m.active === false ? 'opacity:0.55;' : '') + '">' +
        '<td>' + App.renderMemberLink(m) +
        (subMeta.length ? '<br><small style="color:var(--text-light);">' + App.escapeHtml(subMeta.join(' · ')) + '</small>' : '') + '</td>' +
        '<td><strong>' + App.escapeHtml(schoolTxt) + '</strong><br><small style="color:var(--text-light);">' + App.escapeHtml(yearTxt) + '</small></td>' +
        '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span><br><small style="color:var(--text-light);">' + App.escapeHtml(stayLabel) + '</small></td>' +
        '<td>' + (tutor ? App.renderMemberLink(tutor) : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td>' + evalSummaryHtml + '</td>' +
        '<td style="white-space:nowrap;">' +
        (canEval ? '<button type="button" class="btn btn-secondary btn-xs" data-add-stu-eval-member="' + App.escapeHtml(m.id) + '">+ Avaliação</button> ' : '') +
        (canEditM ? '<button type="button" class="btn btn-secondary btn-xs" data-edit-student="' + App.escapeHtml(m.id) + '">Editar</button> ' : '') +
        (canEditM ? (m.id === user.id
          ? '<button type="button" class="btn btn-danger btn-xs" disabled>Remover</button>'
          : '<button type="button" class="btn btn-danger btn-xs" data-delete-student="' + App.escapeHtml(m.id) + '">Remover</button>') : '') +
        (!canEditM && !canEval ? '<span style="color:var(--text-light);font-size:12px;">Só consulta</span>' : '') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    function renderSortTh(key, label) {
      var active = ui.listSort && ui.listSort.key === key;
      var dir = active ? ui.listSort.dir : 'asc';
      var ind = active ? (dir === 'asc' ? '▲' : '▼') : '⇅';
      var ariaSort = active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
      return '<th class="sortable' + (active ? ' sorted' : '') + '" data-stu-sort="' + key + '" tabindex="0" role="button" aria-sort="' + ariaSort + '">' + App.escapeHtml(label) + ' <span class="sort-ind">' + ind + '</span></th>';
    }

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Alunos na Equipa (' + students.length + ')</h3>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="stu-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="stu-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="stu-export-pdf">Exportar PDF</button>' +
      (canManage ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-student">+ Adicionar Aluno</button>' : '') +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <select class="input-select" multiple data-ms="" id="stu-flt-sector" aria-label="Filtrar alunos por sector">' + sectorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="stu-flt-school" aria-label="Filtrar alunos por faculdade">' + schoolOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="stu-flt-year" aria-label="Filtrar alunos por ano curricular">' + curYearOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="stu-flt-tutor" aria-label="Filtrar alunos por tutor">' + tutorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="stu-flt-status" aria-label="Filtrar alunos por estado">' + statusOpts + '</select>' +
      '    <button type="button" class="btn btn-ghost btn-sm" id="stu-flt-reset">Limpar</button>' +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr>' +
      renderSortTh('name', 'Aluno / Nº / Email') +
      renderSortTh('school', 'Faculdade / Ano') +
      renderSortTh('sector', 'Sector / Permanência') +
      renderSortTh('tutor', 'Tutor / Orientador') +
      '<th>Avaliações</th><th>Ações</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">Sem alunos para os critérios selecionados.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  function renderEvaluationsTab() {
    var students = App.Store.getStudents().sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var canCreateAny = students.some(function (m) { return App.Store.Permissions.canManageStudentEvaluation(m.id); });
    var evals = getFilteredEvaluations();
    var effEvalSector = getEffectiveSectorFilter(ui.evalFilters.sector);

    var sectorOpts = buildSectorOptions(effEvalSector);
    var studentOpts = '<option value="ALL">Todos os Alunos</option>' + students.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + App.msSel(ui.evalFilters.memberId, m.id) + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) + ' · ' + App.escapeHtml(m.sector) + ')</option>';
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
      var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean);
      var canEdit = App.Store.Permissions.canManageStudentEvaluation(ev.memberId);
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
      var schoolTxt = (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim();
      var yearTxt = (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();

      return (
        '<tr>' +
        '<td>' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(schoolTxt + ' · ' + yearTxt + ' · ' + m.sector) + '</small></td>' +
        '<td>' + (ev.subject ? '<strong>' + App.escapeHtml(ev.subject) + '</strong>' : '<span style="color:var(--text-light);">—</span>') +
        (ev.notes ? '<br><small style="color:var(--text-muted);">' + App.escapeHtml(ev.notes) + '</small>' : '') + '</td>' +
        '<td>' + D.formatDatePT(ev.evaluationDate) + dateConflictBadge + '</td>' +
        '<td>' + (jury.length ? jury.map(function (j, idx) { return '<div>' + (idx + 1) + '. ' + App.escapeHtml(j) + '</div>'; }).join('') : '<span style="color:var(--text-light);">—</span>') + '</td>' +
        '<td class="num">' + scoreCell + '</td>' +
        '<td style="white-space:nowrap;">' +
        (canEdit ? '<button type="button" class="btn btn-secondary btn-xs" data-edit-stu-eval="' + App.escapeHtml(ev.id) + '">Editar</button> <button type="button" class="btn btn-danger btn-xs" data-del-stu-eval="' + App.escapeHtml(ev.id) + '">Eliminar</button>' : '—') +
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
        toggleAllEvalBtn = '<button type="button" class="btn btn-ghost btn-sm" id="sev-toggle-all" data-all-collapsed="' + (allEvalCollapsed ? '1' : '0') + '">' + (allEvalCollapsed ? 'Expandir todos' : 'Recolher todos') + '</button>';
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
          '<tr class="sector-group-row" data-stu-eval-toggle="' + App.escapeHtml(g.sectorId) + '" role="button" tabindex="0" aria-expanded="' + (!isCollapsed ? 'true' : 'false') + '">' +
          '  <td colspan="6">' +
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
      '    <div><h3 class="card-title">Avaliações de Alunos (' + evals.length + ')</h3><small style="color:var(--text-light);">Registo simplificado (data, classificação 0,0–20,0, designação e júri) · Conflitos verificados com Internos e Alunos</small></div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="stu-eval-export-ics" title="Exportar avaliações filtradas para Outlook / Google Calendar (.ics)">Exportar .ICS</button>' +
      (canCreateAny ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-stu-evaluation">+ Nova Avaliação</button>' : '') +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <select class="input-select" multiple data-ms="" id="sev-flt-sector" aria-label="Filtrar avaliações por sector">' + sectorOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="sev-flt-member" aria-label="Filtrar avaliações por aluno">' + studentOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="sev-flt-year" aria-label="Filtrar por ano civil">' + civilYearOpts + '</select>' +
      '    <select class="input-select" multiple data-ms="" id="sev-flt-status" aria-label="Filtrar avaliações por estado">' + evStatusOpts + '</select>' +
      toggleAllEvalBtn +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Aluno</th><th>Designação / Notas</th><th>Data</th><th>Júri (até 3)</th><th class="num">Classificação</th><th>Ações</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">Sem avaliações registadas para estes filtros.</td></tr>') +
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
    var hasCoordStudent = App.Store.getStudents().some(function (m) {
      return m.active !== false && isCoordSector(m.sector);
    });
    if (!hasCoordStudent && isCoordSector(ui.ganttSector)) {
      ui.ganttSector = 'ALL';
    }
    var ganttSectors = visibleSectors.filter(function (s) {
      return App.AreaFilter.allows(ui.areaFilter, s.id) && !isCoordSector(s.id) || hasCoordStudent;
    });
    var effGanttSector = visibleSectors.length === 1 ? visibleSectors[0].id : ui.ganttSector;
    var sectorButtons = visibleSectors.length > 1
      ? '<button type="button" class="segmented-btn' + (effGanttSector === 'ALL' ? ' active' : '') + '" data-stu-gantt-sector="ALL">Todos</button>' +
        ganttSectors.map(function (s) {
          return '<button type="button" class="segmented-btn' + (effGanttSector === s.id ? ' active' : '') + '" data-stu-gantt-sector="' + App.escapeHtml(s.id) + '">' + App.escapeHtml(s.label) + '</button>';
        }).join('')
      : (visibleSectors[0] ? '<span class="badge" style="background:' + visibleSectors[0].bg + ';color:' + visibleSectors[0].color + ';">' + App.escapeHtml(visibleSectors[0].label) + '</span>' : '');

    var students = App.Store.getStudents().filter(function (m) {
      if (m.active === false) return false;
      if (!App.Flt.match(effGanttSector, m.sector)) return false;
      if (!App.AreaFilter.allows(ui.areaFilter, m.sector)) return false;
      if (!App.matchesMemberSearch(m, ui.search)) return false;
      return App.Store.isMemberActiveInRange(m, yearStart, yearEnd);
    }).sort(function (a, b) {
      var sCmp = a.sector.localeCompare(b.sector, 'pt');
      return sCmp !== 0 ? sCmp : App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    var monthHeaders = D.MONTH_SHORT.map(function (m) { return '<th>' + m + '</th>'; }).join('');
    var monthlyTot = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    function renderGanttRow(m, secMonthly) {
      var cells = [];
      var schoolTxt = (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim();
      var yearTxt = (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();

      for (var mo = 0; mo < 12; mo++) {
        var mStart = year + '-' + D.pad2(mo + 1) + '-01';
        var mEnd = year + '-' + D.pad2(mo + 1) + '-' + D.pad2(D.daysInMonth(year, mo));
        var inStay = App.Store.isMemberActiveInRange(m, mStart, mEnd);

        if (inStay) {
          monthlyTot[mo] += 1;
          if (secMonthly) secMonthly[mo] += 1;
        }

        var stayBar = inStay ? '<div class="intern-stay-bar" title="Permanência no sector"></div>' : '';
        cells.push('<td class="intern-gantt-cell"><div class="intern-gantt-stack">' + stayBar + '</div></td>');
      }

      return (
        '<tr>' +
        '<td class="col-person">' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector + ' · ' + schoolTxt + ' · ' + yearTxt) + '</small></td>' +
        cells.join('') +
        '</tr>'
      );
    }

    var groupGanttBySector = effGanttSector === 'ALL' && visibleSectors.length > 1 && students.length > 0;
    var rowsHtml = '';
    var toggleAllGanttBtn = '';
    if (groupGanttBySector) {
      var ganttGroups = groupByConfiguredSector(students, function (m) { return m.sector; });
      var allGanttCollapsed = ganttGroups.length > 0 && ganttGroups.every(function (g) { return !!ui.ganttCollapsed[g.sectorId]; });
      if (ganttGroups.length > 0) {
        toggleAllGanttBtn = '<button type="button" class="btn btn-ghost btn-sm" id="stu-gantt-toggle-all" data-all-collapsed="' + (allGanttCollapsed ? '1' : '0') + '">' + (allGanttCollapsed ? 'Expandir todos' : 'Recolher todos') + '</button>';
      }
      rowsHtml = ganttGroups.map(function (g) {
        var isCollapsed = !!ui.ganttCollapsed[g.sectorId];
        var secMonthly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        var innerRows = g.items.map(function (m) {
          return renderGanttRow(m, secMonthly);
        }).join('');
        var countLabel = g.items.length + (g.items.length === 1 ? ' aluno' : ' alunos');
        var hdr = (
          '<tr class="sector-group-row" data-stu-gantt-toggle="' + App.escapeHtml(g.sectorId) + '" role="button" tabindex="0" aria-expanded="' + (!isCollapsed ? 'true' : 'false') + '">' +
          '<td class="col-person">' +
          '  <span class="sector-group-chevron">' + (isCollapsed ? '▸' : '▾') + '</span> ' +
          '  <span class="badge" style="background:' + g.meta.bg + ';color:' + g.meta.color + ';">' + App.escapeHtml(g.meta.label) + '</span>' +
          '  <br><small class="sector-group-meta">' + App.escapeHtml(countLabel) + '</small>' +
          '</td>' +
          secMonthly.map(function (v) { return '<td style="text-align:center;">' + v + '</td>'; }).join('') +
          '</tr>'
        );
        return hdr + (isCollapsed ? '' : innerRows);
      }).join('');
    } else {
      rowsHtml = students.map(function (m) {
        return renderGanttRow(m, null);
      }).join('');
    }

    var footerTot = '<tr style="background:var(--surface-alt);font-weight:700;"><td class="col-person">Total Alunos</td>' + monthlyTot.map(function (v) { return '<td style="text-align:center;">' + v + '</td>'; }).join('') + '</tr>';

    return (
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '      <h3 class="card-title">Mapa Temporal de Alunos (' + year + ')</h3>' +
      '      <button type="button" class="btn btn-secondary btn-xs" id="stu-gantt-prev">◀</button>' +
      '      <button type="button" class="btn btn-secondary btn-xs" id="stu-gantt-next">▶</button>' +
      '    </div>' +
      '    <div class="legend-bar">' +
      '      <span class="legend-item"><span class="dot" style="background:var(--primary)"></span> Permanência no Sector</span>' +
      '    </div>' +
      '  </div>' +
      '  <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '    <span style="font-size:12px;font-weight:600;color:var(--text-muted);">Sector:</span>' +
      (visibleSectors.length > 1
        ? '<div class="segmented" role="group" aria-label="Filtrar Mapa Temporal de Alunos por Sector">' + sectorButtons + '</div>'
        : sectorButtons) +
      toggleAllGanttBtn +
      '  </div>' +
      '  <div class="gantt-wrap"><table class="gantt-table"><thead><tr><th class="col-person">Aluno</th>' + monthHeaders + '</tr></thead>' +
      '  <tbody>' + (rowsHtml || '<tr><td colspan="13" class="empty-state">Sem alunos ativos para este ano.</td></tr>') + '</tbody>' +
      '  <tfoot>' + footerTot + '</tfoot>' +
      '  </table></div>' +
      '</div>'
    );
  }

  function render() {
    var tabs = [
      { id: 'lista', label: 'Lista de Alunos' },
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
        return '<button type="button" class="segmented-btn' + (ui.subTab === t.id ? ' active' : '') + '" data-stu-tab="' + t.id + '">' + t.label + '</button>';
      }).join('') +
      '    </div>' +
      '    ' + App.renderSearchBox('stu-search', ui.search, 'Pesquisar aluno (nome ou n.º)') +
      '    <span style="font-size:12px;color:var(--text-light);">Sincronização bidirecional: Alunos ↔ Equipa · Excluídos dos alertas de cobertura</span>' +
      '  </div>' +
      '</div>'
    );

    var body = '';
    if (ui.subTab === 'lista') body = renderStudentsListTab();
    else if (ui.subTab === 'avaliacoes') body = renderEvaluationsTab();
    else body = renderGanttTab();

    var alertHtml = '';
    if (ui.lastEvalAlert) {
      var alertCls = ui.lastEvalAlert.level === 'danger' ? 'banner-danger' : 'banner-warning';
      alertHtml = (
        '<div id="sev-conflict-banner" class="banner ' + alertCls + ' no-print">' +
        '  <div><strong>' + App.escapeHtml(ui.lastEvalAlert.title) + '</strong><div style="margin-top:2px;">' + App.escapeHtml(ui.lastEvalAlert.message) + '</div></div>' +
        '  <button type="button" class="icon-btn" id="sev-alert-dismiss" aria-label="Dispensar alerta" title="Dispensar">✕</button>' +
        '</div>'
      );
    }

    var areaHtml = App.AreaFilter.render(ui.areaFilter, 'stu');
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
    App.AreaFilter.bind(container, ui.areaFilter, 'stu', rerender);
    App.bindSearchBox(container, 'stu-search', function (v) { ui.search = v; rerender(); });
    var dismissBtn = container.querySelector('#sev-alert-dismiss');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        ui.lastEvalAlert = null;
        rerender();
      });
    }
    container.querySelectorAll('[data-stu-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.subTab = btn.getAttribute('data-stu-tab');
        rerender();
      });
    });

    var fltSec = container.querySelector('#stu-flt-sector');
    var fltSchool = container.querySelector('#stu-flt-school');
    var fltYear = container.querySelector('#stu-flt-year');
    var fltTutor = container.querySelector('#stu-flt-tutor');
    var fltStatus = container.querySelector('#stu-flt-status');
    var fltReset = container.querySelector('#stu-flt-reset');
    if (fltSec) fltSec.addEventListener('change', function () { ui.filters.sector = App.readFilter(fltSec); rerender(); });
    if (fltSchool) fltSchool.addEventListener('change', function () { ui.filters.school = App.readFilter(fltSchool); rerender(); });
    if (fltYear) fltYear.addEventListener('change', function () { ui.filters.curricularYear = App.readFilter(fltYear); rerender(); });
    if (fltTutor) fltTutor.addEventListener('change', function () { ui.filters.tutorId = App.readFilter(fltTutor); rerender(); });
    if (fltStatus) fltStatus.addEventListener('change', function () { ui.filters.status = App.readFilter(fltStatus); rerender(); });
    if (fltReset) fltReset.addEventListener('click', function () {
      ui.search = '';
      ui.filters = { sector: 'ALL', school: 'ALL', curricularYear: 'ALL', tutorId: 'ALL', status: 'active' };
      rerender();
    });

    container.querySelectorAll('[data-stu-sort]').forEach(function (th) {
      function toggleSort() {
        var key = th.getAttribute('data-stu-sort');
        if (!key) return;
        if (ui.listSort.key === key) {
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

    var addBtn = container.querySelector('#btn-add-student');
    if (addBtn) addBtn.addEventListener('click', function () { App.Modals.openStudentModal(null); });

    container.querySelectorAll('[data-edit-student]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openStudentModal(btn.getAttribute('data-edit-student'));
      });
    });

    container.querySelectorAll('[data-delete-student]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-delete-student');
        var member = App.Store.getMemberById(id);
        if (!member) return;
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Remover aluno',
          message: 'Tem a certeza que pretende remover "' + App.formatMemberName(member) + '" da equipa e da lista de Alunos?',
          confirmLabel: 'Remover',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteMember(id);
          App.UI.toast('Aluno removido.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-add-stu-eval-member]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openStudentEvaluationModal({ memberId: btn.getAttribute('data-add-stu-eval-member') });
      });
    });

    var addEvalBtn = container.querySelector('#btn-add-stu-evaluation');
    if (addEvalBtn) addEvalBtn.addEventListener('click', function () { App.Modals.openStudentEvaluationModal({}); });

    container.querySelectorAll('[data-edit-stu-eval]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openStudentEvaluationModal({ evaluationId: btn.getAttribute('data-edit-stu-eval') });
      });
    });

    container.querySelectorAll('[data-del-stu-eval]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Eliminar avaliação',
          message: 'Tem a certeza que pretende eliminar esta avaliação de aluno?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteStudentEvaluation(btn.getAttribute('data-del-stu-eval'));
          App.UI.toast('Avaliação eliminada.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var eSec = container.querySelector('#sev-flt-sector');
    var eMem = container.querySelector('#sev-flt-member');
    var eYr = container.querySelector('#sev-flt-year');
    var eSt = container.querySelector('#sev-flt-status');
    if (eSec) eSec.addEventListener('change', function () { ui.evalFilters.sector = App.readFilter(eSec); rerender(); });
    if (eMem) eMem.addEventListener('change', function () { ui.evalFilters.memberId = App.readFilter(eMem); rerender(); });
    if (eYr) eYr.addEventListener('change', function () { ui.evalFilters.year = App.readFilter(eYr); rerender(); });
    if (eSt) eSt.addEventListener('change', function () { ui.evalFilters.status = App.readFilter(eSt); rerender(); });

    container.querySelectorAll('[data-stu-eval-toggle]').forEach(function (row) {
      function toggleEvalGroup() {
        var sec = row.getAttribute('data-stu-eval-toggle');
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

    var evToggleAll = container.querySelector('#sev-toggle-all');
    if (evToggleAll) {
      evToggleAll.addEventListener('click', function () {
        var expandAll = evToggleAll.getAttribute('data-all-collapsed') === '1';
        container.querySelectorAll('[data-stu-eval-toggle]').forEach(function (row) {
          ui.evalCollapsed[row.getAttribute('data-stu-eval-toggle')] = !expandAll;
        });
        rerender();
      });
    }

    var gPrev = container.querySelector('#stu-gantt-prev');
    var gNext = container.querySelector('#stu-gantt-next');
    if (gPrev) gPrev.addEventListener('click', function () { ui.ganttYear -= 1; rerender(); });
    if (gNext) gNext.addEventListener('click', function () { ui.ganttYear += 1; rerender(); });
    container.querySelectorAll('[data-stu-gantt-sector]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.ganttSector = btn.getAttribute('data-stu-gantt-sector') || 'ALL';
        rerender();
      });
    });

    container.querySelectorAll('[data-stu-gantt-toggle]').forEach(function (row) {
      function toggleGanttGroup() {
        var sec = row.getAttribute('data-stu-gantt-toggle');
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

    var gToggleAll = container.querySelector('#stu-gantt-toggle-all');
    if (gToggleAll) {
      gToggleAll.addEventListener('click', function () {
        var expandAll = gToggleAll.getAttribute('data-all-collapsed') === '1';
        container.querySelectorAll('[data-stu-gantt-toggle]').forEach(function (row) {
          ui.ganttCollapsed[row.getAttribute('data-stu-gantt-toggle')] = !expandAll;
        });
        rerender();
      });
    }

    var expCsv = container.querySelector('#stu-export-csv');
    if (expCsv) {
      expCsv.addEventListener('click', function () {
        var effSector = getEffectiveSectorFilter(ui.filters.sector);
        var list = getFilteredStudents(Object.assign({}, ui.filters, { sector: effSector }));
        var headers = ['Nome', 'Email', 'Nº Aluno', 'Faculdade', 'Ano Curricular', 'Sector', 'Tutor', 'Permanência Início', 'Permanência Fim', 'Observações', 'Estado'];
        var rows = list.map(function (m) {
          var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
          return [
            App.formatMemberName(m),
            m.email || '',
            m.studentNumber || '',
            m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
            m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR,
            m.sector,
            tutor ? App.formatMemberName(tutor) : '',
            m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
            m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
            m.trainingNotes || '',
            m.active === false ? 'Inativo' : 'Ativo'
          ];
        });
        App.Store.exportCSV('alunos_' + D.todayISO() + '.csv', headers, rows);
        App.UI.toast('Lista de alunos exportada para CSV.', 'success');
      });
    }

    var expXlsx = container.querySelector('#stu-export-xlsx');
    if (expXlsx) {
      expXlsx.addEventListener('click', async function () {
        try {
          var effSector = getEffectiveSectorFilter(ui.filters.sector);
          await App.XlsxExport.exportStudentsXLSX(
            getFilteredStudents(Object.assign({}, ui.filters, { sector: effSector })),
            getVisibleEvaluations(),
            formatFiltersSummary()
          );
          App.UI.toast('Relatório de alunos exportado para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var expPdf = container.querySelector('#stu-export-pdf');
    if (expPdf) {
      expPdf.addEventListener('click', function () {
        try {
          var effSector = getEffectiveSectorFilter(ui.filters.sector);
          var runStu = function () {
            App.PdfExport.exportStudentsPDF(
              getFilteredStudents(Object.assign({}, ui.filters, { sector: effSector })),
              getVisibleEvaluations(),
              formatFiltersSummary()
            );
          };
          if (App.PdfDialog) {
            App.PdfDialog.run({ key: 'alunos', title: 'PDF — Alunos', sections: [
              { id: 'resumo', label: 'Resumo' },
              { id: 'lista', label: 'Lista nominal de alunos' },
              { id: 'avaliacoes', label: 'Avaliações' }
            ] }, runStu);
            return;
          }
          runStu();
          App.UI.toast('PDF de alunos gerado com sucesso.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
        }
      });
    }

    var evalIcsBtn = container.querySelector('#stu-eval-export-ics');
    if (evalIcsBtn) {
      evalIcsBtn.addEventListener('click', function () {
        try {
          var evs = getFilteredEvaluations();
          if (evs.length === 0) {
            App.UI.toast('Sem avaliações filtradas para exportar.', 'warning');
            return;
          }
          App.IcsExport.exportStudentEvaluationsICS(evs, 'avaliacoes_alunos_' + D.todayISO() + '.ics', 'Avaliações de Alunos');
          App.UI.toast('Avaliações exportadas para .ICS (' + evs.length + ').', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar .ICS: ' + err.message, 'error');
        }
      });
    }
  }

  App.Views = App.Views || {};
  App.Views.Students = {
    render: render,
    bind: bind,
    setEvalAlert: setEvalAlert,
    setSubTab: function (tab) {
      if (tab === 'lista' || tab === 'avaliacoes' || tab === 'mapa') {
        ui.subTab = tab;
      }
    }
  };
})(window);
