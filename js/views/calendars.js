(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var ALL_SECTOR_IDS = App.CONFIG.SECTORS.map(function (s) { return s.id; });

  var activeDragMouseUp = null;

  var VALID_SUBVIEWS = ['anual', 'mensal', 'mensal_resumo', 'semanal', 'diario', 'lista'];

  var ui = {
    subView: 'mensal', // 'anual' | 'mensal' | 'mensal_resumo' | 'semanal' | 'diario' | 'lista'
    annualMode: 'heatmap', // 'heatmap' | 'gantt'
    weeklyGroupBy: 'sector', // 'sector' | 'category'
    monthlyGroupBy: 'sector', // 'sector' | 'category'
    monthlyCollapsed: {},
    weeklyCollapsed: {},
    alertsCollapsed: false,
    listYearScope: 'all', // 'all' | 'year'
    anchorDate: D.todayISO(),
    calArea: 'ALL', // 'ALL' | 'A'..'D' | 'DIR'
    showSectorPills: false,
    filters: {
      sectors: ALL_SECTOR_IDS.slice(),
      category: 'ALL',
      memberId: 'ALL',
      reason: 'ALL',
      includePending: true
    },
    listSearch: '',
    listSortBy: 'startDate',
    listSortDir: 'asc'
  };

  function isPlainObject(val) {
    return !!val && typeof val === 'object' && !Array.isArray(val);
  }

  function sanitizeCollapsedMap(raw) {
    var out = {};
    if (!isPlainObject(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      if (raw[k] === true) out[k] = true;
    });
    return out;
  }

  function loadCalendarPrefs() {
    var key = App.CONFIG && App.CONFIG.CALENDAR_PREFS_KEY;
    if (!key || !global.localStorage) return;
    try {
      var raw = global.localStorage.getItem(key);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) return;
      if (VALID_SUBVIEWS.indexOf(parsed.subView) >= 0) ui.subView = parsed.subView;
      if (parsed.annualMode === 'heatmap' || parsed.annualMode === 'gantt') ui.annualMode = parsed.annualMode;
      if (parsed.monthlyGroupBy === 'sector' || parsed.monthlyGroupBy === 'category') ui.monthlyGroupBy = parsed.monthlyGroupBy;
      if (parsed.weeklyGroupBy === 'sector' || parsed.weeklyGroupBy === 'category') ui.weeklyGroupBy = parsed.weeklyGroupBy;
      if (parsed.listYearScope === 'all' || parsed.listYearScope === 'year') ui.listYearScope = parsed.listYearScope;
      if (typeof parsed.alertsCollapsed === 'boolean') ui.alertsCollapsed = parsed.alertsCollapsed;
      if (isPlainObject(parsed.monthlyCollapsed)) ui.monthlyCollapsed = sanitizeCollapsedMap(parsed.monthlyCollapsed);
      if (isPlainObject(parsed.weeklyCollapsed)) ui.weeklyCollapsed = sanitizeCollapsedMap(parsed.weeklyCollapsed);
      if (typeof parsed.calArea === 'string' && /^(ALL|DIR|[A-Z])$/.test(parsed.calArea)) ui.calArea = parsed.calArea;
      if (typeof parsed.showSectorPills === 'boolean') ui.showSectorPills = parsed.showSectorPills;
      if (Array.isArray(parsed.sectors) && parsed.sectors.length) {
        ui.filters.sectors = parsed.sectors.filter(function (x) { return typeof x === 'string'; });
      }
    } catch (e) {}
  }

  function saveCalendarPrefs() {
    var key = App.CONFIG && App.CONFIG.CALENDAR_PREFS_KEY;
    if (!key || !global.localStorage) return;
    try {
      global.localStorage.setItem(key, JSON.stringify({
        subView: ui.subView,
        annualMode: ui.annualMode,
        monthlyGroupBy: ui.monthlyGroupBy,
        weeklyGroupBy: ui.weeklyGroupBy,
        listYearScope: ui.listYearScope,
        alertsCollapsed: ui.alertsCollapsed,
        monthlyCollapsed: ui.monthlyCollapsed,
        weeklyCollapsed: ui.weeklyCollapsed,
        calArea: ui.calArea,
        showSectorPills: ui.showSectorPills,
        sectors: ui.filters.sectors
      }));
    } catch (e) {}
  }

  loadCalendarPrefs();

  function getVisibleSectorIds() {
    if (App.Store && App.Store.Permissions && App.Store.Permissions.getVisibleSectors) {
      return App.Store.Permissions.getVisibleSectors().map(function (s) { return s.id; });
    }
    return ALL_SECTOR_IDS.slice();
  }

  function getNormalizedSectorsFilter() {
    var visibleIds = getVisibleSectorIds();
    if (visibleIds.length === 1) return visibleIds.slice();
    return ui.filters.sectors.filter(function (id) { return visibleIds.indexOf(id) >= 0; });
  }

  function getActiveFilterObj() {
    return {
      sectors: getNormalizedSectorsFilter(),
      category: ui.filters.category,
      memberId: ui.filters.memberId
    };
  }

  function renderMemberLink(member) {
    var displayName = App.formatMemberName(member);
    return (
      '<button type="button" class="member-name-link" data-open-member-list="' + App.escapeHtml(member.id) + '" ' +
      'title="' + App.escapeHtml('Ver lista de ausências de ' + displayName) + '">' +
      App.escapeHtml(displayName) +
      '</button>'
    );
  }

  function getActiveFilterChips() {
    var chips = [];
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var activeSectors = getNormalizedSectorsFilter();
    if (visibleSectors.length > 1 && activeSectors.length !== visibleSectors.length) {
      var areaIds = ui.calArea === 'ALL' ? [] : visibleSectors.filter(function (s) { return App.getSectorGroupKey(s.id) === ui.calArea; }).map(function (s) { return s.id; });
      var wholeArea = areaIds.length && areaIds.length === activeSectors.length && areaIds.every(function (id) { return activeSectors.indexOf(id) >= 0; });
      if (wholeArea) {
        chips.push({ key: 'sectors', label: ui.calArea === 'DIR' ? 'Coordenação/Direção' : App.getAreaMeta(ui.calArea).name });
      } else {
        var secLabel = activeSectors.length === 0 ? 'Nenhum' : activeSectors.join(', ');
        chips.push({ key: 'sectors', label: 'Sectores: ' + secLabel });
      }
    }
    if (ui.filters.category !== 'ALL') {
      var cMeta = App.getCategoryMeta(ui.filters.category);
      chips.push({ key: 'category', label: 'Categoria: ' + cMeta.label });
    }
    if (ui.filters.memberId !== 'ALL') {
      var membersList = (App.Store.getState && App.Store.getState().members) || [];
      var mFound = membersList.find(function (m) { return m.id === ui.filters.memberId; });
      var mLabel = mFound ? App.formatMemberName(mFound) : ui.filters.memberId;
      chips.push({ key: 'member', label: 'Pessoa: ' + mLabel });
    }
    if (ui.filters.reason !== 'ALL') {
      var rMeta = App.getReasonMeta(ui.filters.reason);
      chips.push({ key: 'reason', label: 'Razão: ' + rMeta.label });
    }
    if (!ui.filters.includePending) {
      chips.push({ key: 'pending', label: 'Sem pendentes' });
    }
    if (ui.subView === 'lista' && ui.listYearScope === 'year') {
      chips.push({ key: 'year', label: 'Ano: ' + D.parseISO(ui.anchorDate).getFullYear() });
    }
    if (ui.subView === 'lista' && ui.listSearch && ui.listSearch.trim()) {
      chips.push({ key: 'search', label: 'Pesquisa: "' + ui.listSearch.trim() + '"' });
    }
    return chips;
  }

  function resetAllFilters() {
    ui.calArea = 'ALL';
    ui.filters = {
      sectors: getVisibleSectorIds(),
      category: 'ALL',
      memberId: 'ALL',
      reason: 'ALL',
      includePending: true
    };
    ui.listSearch = '';
    ui.listYearScope = 'all';
    saveCalendarPrefs();
  }

  function clearSingleFilter(key) {
    if (key === 'sectors') { ui.filters.sectors = getVisibleSectorIds(); ui.calArea = 'ALL'; }
    else if (key === 'category') ui.filters.category = 'ALL';
    else if (key === 'member') ui.filters.memberId = 'ALL';
    else if (key === 'reason') ui.filters.reason = 'ALL';
    else if (key === 'pending') ui.filters.includePending = true;
    else if (key === 'year') { ui.listYearScope = 'all'; saveCalendarPrefs(); }
    else if (key === 'search') ui.listSearch = '';
  }

  function renderClearFiltersButton() {
    var chips = getActiveFilterChips();
    var count = chips.length;
    var hasFilters = count > 0;
    return (
      '<button type="button" class="btn ' + (hasFilters ? 'btn-filter-clear active' : 'btn-ghost') + ' btn-sm no-print" ' +
      'data-clear-filters="all"' + (hasFilters ? '' : ' disabled') + ' ' +
      'title="' + (hasFilters ? 'Remover todos os filtros ativos (sectores, categorias, pessoas, razão)' : 'Sem filtros ativos') + '">' +
      '✕ Remover filtros' + (hasFilters ? ' (' + count + ')' : '') +
      '</button>'
    );
  }

  function renderActiveFiltersChipsOnly() {
    var chips = getActiveFilterChips();
    if (chips.length === 0) return '';
    var chipsHtml = chips.map(function (ch) {
      return (
        '<button type="button" class="active-filter-chip" data-clear-filter="' + App.escapeHtml(ch.key) + '" title="Remover este filtro">' +
        '<span>' + App.escapeHtml(ch.label) + '</span>' +
        '<span class="chip-close" aria-hidden="true">✕</span>' +
        '</button>'
      );
    }).join('');
    return (
      '<div class="active-filters-strip no-print">' +
      '  <span class="active-filters-label">Filtros ativos:</span>' +
      chipsHtml +
      '</div>'
    );
  }

  function openMemberInList(memberId) {
    if (!memberId) return;
    var state = App.Store.getState();
    var member = (state.members || []).find(function (m) { return m.id === memberId; });
    if (member) {
      var visibleIds = getVisibleSectorIds();
      if (visibleIds.indexOf(member.sector) >= 0 && ui.filters.sectors.indexOf(member.sector) < 0) {
        ui.filters.sectors = ui.filters.sectors.concat([member.sector]);
      }
      if (ui.filters.category !== 'ALL' && ui.filters.category !== member.category) {
        ui.filters.category = 'ALL';
      }
    }
    ui.filters.memberId = memberId;
    ui.listSearch = '';
    ui.subView = 'lista';
    saveCalendarPrefs();
  }

  function buildCollapsibleGroupRows(opts) {
    var isBySector = opts.groupBy !== 'category';
    // Agrupa cada pessoa pela enfermaria onde esteve colocada no período mostrado (histórico de colocações).
    var secCache = {};
    function secOf(m) {
      if (!opts.refStart) return m.sector;
      if (!(m.id in secCache)) secCache[m.id] = App.Store.getMemberMainSector(m, opts.refStart, opts.refEnd || opts.refStart, getActiveFilterObj());
      return secCache[m.id];
    }
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var topDefs = isBySector
      ? visibleSectors.map(function (s) { return { id: s.id, label: 'Sector ' + s.label, meta: s, kind: 'sector' }; })
      : App.CONFIG.CATEGORIES.map(function (c) { return { id: c.id, label: c.label, meta: c, kind: 'category' }; });
    var subDefs = isBySector
      ? App.CONFIG.CATEGORIES.map(function (c) { return { id: c.id, label: c.label, meta: c, kind: 'category' }; })
      : visibleSectors.map(function (s) { return { id: s.id, label: 'Sector ' + s.label, meta: s, kind: 'sector' }; });

    function renderBadge(def) {
      return def.kind === 'sector'
        ? '<span class="badge" style="background:' + def.meta.bg + ';color:' + def.meta.color + ';">' + App.escapeHtml(def.label) + '</span>'
        : '<span class="dot" style="background:' + def.meta.color + ';margin-right:6px;"></span><span>' + App.escapeHtml(def.label) + '</span>';
    }

    var rows = [];
    var topKeys = [];
    var subKeys = [];

    topDefs.forEach(function (top) {
      var topMembers = opts.members.filter(function (m) {
        return isBySector ? secOf(m) === top.id : m.category === top.id;
      });
      if (topMembers.length === 0) return;

      var topKey = opts.groupBy + ':top:' + top.id;
      topKeys.push(topKey);
      var isTopCollapsed = !!opts.collapsedMap[topKey];

      rows.push(
        '<tr class="mp-group-row" ' + opts.toggleAttr + '="' + App.escapeHtml(topKey) + '" role="button" tabindex="0" aria-expanded="' + (!isTopCollapsed ? 'true' : 'false') + '">' +
        '<td class="col-member mp-group-cell">' +
        '  <span class="mp-group-chevron">' + (isTopCollapsed ? '▸' : '▾') + '</span> ' +
        renderBadge(top) +
        '  <span class="mp-group-count">(' + topMembers.length + ')</span>' +
        '</td>' +
        '<td colspan="' + opts.colSpanFill + '" class="mp-group-fill"></td>' +
        '</tr>'
      );

      subDefs.forEach(function (sub) {
        var subMembers = topMembers.filter(function (m) {
          return isBySector ? m.category === sub.id : secOf(m) === sub.id;
        });
        if (subMembers.length === 0) return;

        var subKey = opts.groupBy + ':sub:' + top.id + '|' + sub.id;
        subKeys.push(subKey);
        if (isTopCollapsed) return;

        var isSubCollapsed = !!opts.collapsedMap[subKey];
        rows.push(
          '<tr class="mp-subgroup-row" ' + opts.toggleAttr + '="' + App.escapeHtml(subKey) + '" role="button" tabindex="0" aria-expanded="' + (!isSubCollapsed ? 'true' : 'false') + '">' +
          '<td class="col-member mp-subgroup-cell">' +
          '  <span class="mp-group-chevron">' + (isSubCollapsed ? '▸' : '▾') + '</span> ' +
          renderBadge(sub) +
          '  <span class="mp-group-count">(' + subMembers.length + ')</span>' +
          '</td>' +
          '<td colspan="' + opts.colSpanFill + '" class="mp-subgroup-fill"></td>' +
          '</tr>'
        );

        if (isSubCollapsed) return;
        subMembers.forEach(function (m) {
          rows.push(opts.renderMemberRow(m));
        });
      });
    });

    var allCollapsed = topKeys.length > 0 && (
      topKeys.every(function (k) { return !!opts.collapsedMap[k]; }) ||
      (subKeys.length > 0 && subKeys.every(function (k) { return !!opts.collapsedMap[k]; }))
    );

    return {
      rowsHtml: rows.join(''),
      topKeys: topKeys,
      subKeys: subKeys,
      allCollapsed: allCollapsed
    };
  }

  function renderToggleAllGroupsButton(btnId, groupRes) {
    if (!groupRes || groupRes.topKeys.length === 0) return '';
    return (
      '<button type="button" class="btn btn-ghost btn-sm" id="' + btnId + '" ' +
      'data-all-collapsed="' + (groupRes.allCollapsed ? '1' : '0') + '" ' +
      'data-top-keys="' + App.escapeHtml(JSON.stringify(groupRes.topKeys)) + '" ' +
      'data-sub-keys="' + App.escapeHtml(JSON.stringify(groupRes.subKeys)) + '">' +
      (groupRes.allCollapsed ? 'Expandir todos' : 'Recolher todos') +
      '</button>'
    );
  }

  function renderBadgesForAbsence(absence, member) {
    var rMeta = App.getReasonMeta(absence.reason);
    var pMeta = App.CONFIG.PERIODS[absence.period] || App.CONFIG.PERIODS.full;
    var sMeta = App.CONFIG.STATUSES[absence.status] || App.CONFIG.STATUSES.pendente;
    var shortPeriod = pMeta.short ? ' (' + pMeta.short + ')' : '';
    var pendingCls = absence.status === 'pendente' ? ' pending' : '';
    var memberDisplay = member ? App.formatMemberName(member) : '';
    var label = memberDisplay + shortPeriod;
    return (
      '<div class="absence-chip' + pendingCls + '" data-absence-id="' + App.escapeHtml(absence.id) + '" ' +
      'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';" ' +
      'title="' + App.escapeHtml((memberDisplay ? memberDisplay + ' · ' : '') + rMeta.label + ' · ' + pMeta.label + ' · ' + sMeta.label) + '">' +
      '<span style="overflow:hidden;text-overflow:ellipsis;">' + App.escapeHtml(label) + '</span>' +
      (absence.status === 'pendente' ? '<span style="font-size:10px;">⏳</span>' : '') +
      '</div>'
    );
  }

  function getPeriodLabel() {
    var d = D.parseISO(ui.anchorDate);
    if (ui.subView === 'anual') return 'Ano ' + d.getFullYear();
    if (ui.subView === 'mensal' || ui.subView === 'mensal_resumo') return D.MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear();
    if (ui.subView === 'semanal') {
      var ws = D.startOfWeekISO(ui.anchorDate);
      var we = D.endOfWeekISO(ui.anchorDate);
      return 'Semana: ' + D.formatDatePT(ws) + ' a ' + D.formatDatePT(we);
    }
    if (ui.subView === 'diario') return D.formatDateLongPT(ui.anchorDate);
    return ui.listYearScope === 'year'
      ? ('Ausências de ' + d.getFullYear())
      : 'Todas as Ausências (Todos os anos)';
  }

  function renderToolbar() {
    var members = App.Store.getActiveMembers();
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var activeSectors = getNormalizedSectorsFilter();

    var sectorChecksHtml = '';
    if (visibleSectors.length > 1) {
      var areaButtons = App.getAreaGroupButtons(visibleSectors);
      if (ui.calArea !== 'ALL' && !areaButtons.some(function (a) { return a.id === ui.calArea; })) ui.calArea = 'ALL';
      var pillSectors = ui.calArea === 'ALL' ? visibleSectors : visibleSectors.filter(function (s) { return App.getSectorGroupKey(s.id) === ui.calArea; });
      var allSectorsChecked = pillSectors.every(function (s) { return activeSectors.indexOf(s.id) >= 0; });
      var areaSeg = areaButtons.length > 1
        ? '<div class="segmented cal-area-seg" role="group" aria-label="Filtrar por área">' +
          '<button type="button" class="segmented-btn' + (ui.calArea === 'ALL' ? ' active' : '') + '" data-cal-area="ALL">Todas</button>' +
          areaButtons.map(function (a) {
            return '<button type="button" class="segmented-btn' + (ui.calArea === a.id ? ' active' : '') + '" data-cal-area="' + App.escapeHtml(a.id) + '">' +
              '<span class="team-area-dot" style="background:' + App.escapeHtml(a.color) + ';"></span>' + App.escapeHtml(a.label) + '</button>';
          }).join('') +
          '</div>'
        : '';
      var partial = !allSectorsChecked;
      var toggleBtn = '<button type="button" class="btn btn-ghost btn-sm" id="flt-sec-toggle" aria-expanded="' + (ui.showSectorPills ? 'true' : 'false') + '">' +
        (ui.showSectorPills ? 'Ocultar enfermarias ▴' : 'Por enfermaria ▾') + (partial && !ui.showSectorPills ? ' •' : '') + '</button>';
      var pills = !ui.showSectorPills ? '' : (
        '<div class="sector-checks" role="group" aria-label="Enfermarias">' +
        '  <label class="sector-check-pill' + (allSectorsChecked ? ' checked' : '') + '">' +
        '    <input type="checkbox" id="flt-sec-all"' + (allSectorsChecked ? ' checked' : '') + '> Todas' +
        '  </label>' +
        pillSectors.map(function (s) {
          var checked = activeSectors.indexOf(s.id) >= 0;
          return (
            '<label class="sector-check-pill' + (checked ? ' checked' : '') + '">' +
            '  <input type="checkbox" class="flt-sec-box" value="' + App.escapeHtml(s.id) + '"' + (checked ? ' checked' : '') + '> ' + App.escapeHtml(s.label) +
            '</label>'
          );
        }).join('') +
        '</div>'
      );
      sectorChecksHtml = '<div class="cal-area-filter">' + areaSeg + toggleBtn + '</div>' + pills;
    } else if (visibleSectors.length === 1) {
      var ownSec = visibleSectors[0];
      sectorChecksHtml = '<span class="badge" style="background:' + ownSec.bg + ';color:' + ownSec.color + ';">Sector ' + App.escapeHtml(ownSec.label) + '</span>';
    }

    var catOpts = '<option value="ALL">Todas as Categorias</option>' + App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '"' + (ui.filters.category === c.id ? ' selected' : '') + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');

    var memberOpts = '<option value="ALL">Todas as Pessoas</option>' + members.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + (ui.filters.memberId === m.id ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.sector) + ')</option>';
    }).join('');

    var reasonOpts = '<option value="ALL">Todas as Razões</option>' + App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<option value="' + App.escapeHtml(r.id) + '"' + (ui.filters.reason === r.id ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var views = [
      { id: 'anual', label: '1. Anual' },
      { id: 'mensal', label: '2. Mensal' },
      { id: 'mensal_resumo', label: '3. Mensal (Resumo)' },
      { id: 'semanal', label: '4. Semanal' },
      { id: 'diario', label: '5. Diário' },
      { id: 'lista', label: '6. Lista' }
    ];

    var viewBtns = views.map(function (v) {
      return '<button type="button" class="segmented-btn' + (ui.subView === v.id ? ' active' : '') + '" data-subview="' + v.id + '">' + v.label + '</button>';
    }).join('');

    var legend = App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<span class="legend-item"><span class="dot" style="background:' + r.color + '"></span>' + App.escapeHtml(r.label) + '</span>';
    }).join('');

    return (
      '<div class="toolbar-card no-print">' +
      '  <div class="toolbar-row">' +
      '    <div class="segmented" role="tablist" aria-label="Vistas de calendário">' + viewBtns + '</div>' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="cal-prev">◀ Anterior</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="cal-today">Hoje</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="cal-next">Seguinte ▶</button>' +
      '      <input type="date" class="input" id="cal-date-picker" value="' + App.escapeHtml(ui.anchorDate) + '" aria-label="Selecionar data" />' +
      '      <button type="button" class="btn btn-primary btn-sm" id="cal-export-pdf" title="Exportar vista atual para PDF">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="toolbar-row">' +
      '    <strong style="font-size:15px;color:var(--text);">' + App.escapeHtml(getPeriodLabel()) + '</strong>' +
      '    <div class="filters-row">' +
      sectorChecksHtml +
      '      <select class="input-select" id="flt-category" aria-label="Filtrar por categoria">' + catOpts + '</select>' +
      '      <select class="input-select" id="flt-member" aria-label="Filtrar por pessoa">' + memberOpts + '</select>' +
      '      <select class="input-select" id="flt-reason" aria-label="Filtrar por razão">' + reasonOpts + '</select>' +
      '      <label class="checkbox-label" data-tooltip="Inclui pedidos pendentes de aprovação nos calendários e no cálculo de presenças."><input type="checkbox" id="flt-pending"' + (ui.filters.includePending ? ' checked' : '') + '> Incluir pendentes</label>' +
      '      <button type="button" class="btn btn-ghost btn-sm" id="flt-reset">Remover filtros</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="legend-bar">' + legend + '<span class="legend-item">· <strong>M</strong>=Manhã · <strong>T</strong>=Tarde · ⏳=Pendente · <span class="dot" style="background:var(--danger)"></span>Alerta cobertura</span></div>' +
      '</div>'
    );
  }

  function renderAnnualView() {
    var year = D.parseISO(ui.anchorDate).getFullYear();
    var today = D.todayISO();
    var members = App.Store.filterMembers(getActiveFilterObj(), { start: year + '-01-01', end: year + '-12-31' });

    var hintText = ui.annualMode === 'gantt'
      ? 'Clique no mês para abrir a vista mensal ou numa pessoa para ver a sua lista de ausências'
      : 'Clique no nome do mês para abrir a vista mensal ou num dia para o detalhe diário';

    var subToggle = (
      '<div class="card-header" style="margin-bottom:0;">' +
      '  <div class="segmented">' +
      '    <button type="button" class="segmented-btn' + (ui.annualMode === 'heatmap' ? ' active' : '') + '" data-annual-mode="heatmap" data-tooltip="Mapa anual de calor: intensidade de cor indica o número de ausências em cada dia.">Mapa Anual (12 Meses)</button>' +
      '    <button type="button" class="segmented-btn' + (ui.annualMode === 'gantt' ? ' active' : '') + '" data-annual-mode="gantt" data-tooltip="Linha temporal mensal por pessoa ao longo de todo o ano.">Linha Temporal por Pessoa</button>' +
      '  </div>' +
      '  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '    <span style="font-size:12px;color:var(--text-light);">' + hintText + '</span>' +
      renderClearFiltersButton() +
      '  </div>' +
      '</div>' +
      renderActiveFiltersChipsOnly()
    );

    if (ui.annualMode === 'gantt') {
      var yearStart = year + '-01-01';
      var yearEnd = year + '-12-31';
      var allAbsences = App.Store.getState().absences.filter(function (a) {
        if (a.status === 'rejeitada') return false;
        if (a.status === 'pendente' && !ui.filters.includePending) return false;
        if (ui.filters.reason !== 'ALL' && a.reason !== ui.filters.reason) return false;
        return a.endDate >= yearStart && a.startDate <= yearEnd;
      });

      var headerMonths = D.MONTH_SHORT.map(function (m, idx) {
        var monthIso = year + '-' + D.pad2(idx + 1) + '-01';
        return '<th class="gantt-month-head"><button type="button" class="gantt-month-jump-btn" data-open-month="' + monthIso + '" title="' + App.escapeHtml('Abrir vista mensal de ' + D.MONTH_NAMES[idx] + ' ' + year) + '">' + App.escapeHtml(m) + '</button></th>';
      }).join('');
      var rowsHtml = members.map(function (m) {
        var mAbs = allAbsences.filter(function (a) { return a.memberId === m.id; });
        var monthCells = [];
        for (var mo = 0; mo < 12; mo++) {
          var mStart = year + '-' + D.pad2(mo + 1) + '-01';
          var mEnd = year + '-' + D.pad2(mo + 1) + '-' + D.pad2(D.daysInMonth(year, mo));
          var inMonth = mAbs.filter(function (a) { return a.endDate >= mStart && a.startDate <= mEnd; });
          var chips = inMonth.map(function (ab) {
            var rMeta = App.getReasonMeta(ab.reason);
            return '<div class="gantt-chip' + (ab.status === 'pendente' ? ' pending' : '') + '" data-absence-id="' + App.escapeHtml(ab.id) + '" style="background:' + rMeta.color + ';" title="' + App.escapeHtml(rMeta.label + ': ' + D.formatDatePT(ab.startDate) + ' a ' + D.formatDatePT(ab.endDate)) + '"></div>';
          }).join('');
          monthCells.push('<td class="gantt-month-cell"><div class="gantt-bars">' + chips + '</div></td>');
        }
        return (
          '<tr>' +
          '<td class="col-person">' + renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(m.category).short) + '</small></td>' +
          monthCells.join('') +
          '</tr>'
        );
      }).join('');

      return (
        '<div class="stack-md">' +
        subToggle +
        '<div class="gantt-wrap"><table class="gantt-table"><thead><tr><th class="col-person">Membro</th>' + headerMonths + '</tr></thead><tbody>' +
        (rowsHtml || '<tr><td colspan="13" class="empty-state">Sem membros para os filtros selecionados.</td></tr>') +
        '</tbody></table></div></div>'
      );
    }

    // Heatmap 12 meses
    var monthsHtml = [];
    for (var mIdx = 0; mIdx < 12; mIdx++) {
      var daysInM = D.daysInMonth(year, mIdx);
      var firstIso = year + '-' + D.pad2(mIdx + 1) + '-01';
      var offset = D.weekdayMon0(firstIso);
      var dayCells = [];
      for (var e = 0; e < offset; e++) {
        dayCells.push('<div class="mini-day empty"></div>');
      }
      var absMonthCount = 0;
      for (var d = 1; d <= daysInM; d++) {
        var iso = year + '-' + D.pad2(mIdx + 1) + '-' + D.pad2(d);
        var snap = App.Store.getDaySnapshot(iso, {
          includePending: ui.filters.includePending,
          reason: ui.filters.reason,
          filters: getActiveFilterObj()
        });
        var absentCount = snap.totals.absentFull + snap.totals.partial;
        absMonthCount += absentCount;
        var cls = ['mini-day'];
        if (iso === today) cls.push('today');
        if (snap.holiday) cls.push('holiday');
        else if (snap.isWeekend) cls.push('weekend');
        if (absentCount > 0) {
          var ratio = snap.totals.total > 0 ? absentCount / snap.totals.total : 0;
          if (ratio >= 0.45) cls.push('heat-4');
          else if (ratio >= 0.25) cls.push('heat-3');
          else if (absentCount >= 2) cls.push('heat-2');
          else cls.push('heat-1');
        }
        var alertDot = snap.coverageAlerts.length > 0 ? '<span class="alert-dot" title="Alerta de cobertura"></span>' : '';
        var tip = D.formatDatePT(iso) + (snap.holiday ? ' (' + snap.holiday.name + ')' : '') + ' · Presentes: ' + D.formatNumberPT(snap.totals.presentFTE) + '/' + snap.totals.total;
        dayCells.push('<button type="button" class="' + cls.join(' ') + '" data-open-day="' + iso + '" title="' + App.escapeHtml(tip) + '">' + d + alertDot + '</button>');
      }
      var monthIso = year + '-' + D.pad2(mIdx + 1) + '-01';
      monthsHtml.push(
        '<div class="mini-month">' +
        '  <div class="mini-month-title"><button type="button" class="month-jump-btn" data-open-month="' + monthIso + '" title="' + App.escapeHtml('Abrir vista mensal de ' + D.MONTH_NAMES[mIdx] + ' ' + year) + '">' + App.escapeHtml(D.MONTH_NAMES[mIdx]) + '</button><small style="color:var(--text-light);font-weight:500;">' + absMonthCount + ' aus.</small></div>' +
        '  <div class="mini-weekdays">' + D.WEEKDAYS_MON_SHORT.map(function (w) { return '<span>' + w.slice(0, 1) + '</span>'; }).join('') + '</div>' +
        '  <div class="mini-days">' + dayCells.join('') + '</div>' +
        '</div>'
      );
    }

    return '<div class="stack-md">' + subToggle + '<div class="year-grid">' + monthsHtml.join('') + '</div></div>';
  }

  function renderMonthlyView() {
    var d = D.parseISO(ui.anchorDate);
    var year = d.getFullYear();
    var month = d.getMonth();
    var firstIso = year + '-' + D.pad2(month + 1) + '-01';
    var gridStart = D.startOfWeekISO(firstIso);
    var lastIso = year + '-' + D.pad2(month + 1) + '-' + D.pad2(D.daysInMonth(year, month));
    var gridEnd = D.endOfWeekISO(lastIso);
    var allDays = D.eachDayBetween(gridStart, gridEnd);
    var today = D.todayISO();
    var canCreate = App.Store.Permissions.canCreateAbsence();

    var cellsHtml = allDays.map(function (iso) {
      var isCurrentMonth = Number(iso.slice(5, 7)) - 1 === month;
      var snap = App.Store.getDaySnapshot(iso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason,
        filters: getActiveFilterObj()
      });
      var filteredMembers = App.Store.filterMembers(getActiveFilterObj(), iso);
      var filteredMap = {};
      filteredMembers.forEach(function (m) { filteredMap[m.id] = m; });
      var dayAbsences = App.Store.getAbsencesOnDay(iso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason
      }).filter(function (a) { return !!filteredMap[a.memberId]; });

      var cls = ['month-cell'];
      if (!isCurrentMonth) cls.push('outside');
      if (snap.isWeekend) cls.push('weekend');
      if (snap.holiday) cls.push('holiday');
      if (iso === today) cls.push('today');

      var hasAlert = snap.coverageAlerts.length > 0;
      var presenceBadge = snap.totals.total > 0
        ? '<span class="presence-pill' + (hasAlert ? ' alert' : '') + '" title="' + (hasAlert ? 'Alerta de cobertura mínima!' : 'Presentes / Total') + '">' +
          D.formatNumberPT(snap.totals.presentFTE) + '/' + snap.totals.total + (hasAlert ? ' ⚠' : '') + '</span>'
        : '';

      var maxChips = 3;
      var visibleAbs = dayAbsences.slice(0, maxChips);
      var extraCount = dayAbsences.length - visibleAbs.length;
      var chipsHtml = visibleAbs.map(function (a) {
        return renderBadgesForAbsence(a, filteredMap[a.memberId]);
      }).join('');

      var holidayHtml = snap.holiday ? '<div class="holiday-tag" title="' + App.escapeHtml(snap.holiday.name) + '">🇵🇹 ' + App.escapeHtml(snap.holiday.name) + '</div>' : '';
      var addBtn = canCreate ? '<button type="button" class="btn btn-ghost btn-xs" data-quick-add="' + iso + '" title="Registar ausência neste dia">+</button>' : '';

      return (
        '<div class="' + cls.join(' ') + '">' +
        '  <div class="month-cell-head">' +
        '    <span class="month-day-num" data-open-day="' + iso + '" title="Ver detalhe do dia">' + Number(iso.slice(8, 10)) + '</span>' +
        '    <div class="month-cell-meta">' + presenceBadge + addBtn + '</div>' +
        '  </div>' +
        holidayHtml +
        chipsHtml +
        (extraCount > 0 ? '<button type="button" class="month-more-link" data-open-day="' + iso + '">+ ' + extraCount + ' mais...</button>' : '') +
        '</div>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card-header" style="margin-bottom:0;">' +
      '    <span style="font-size:12px;color:var(--text-light);">Clique num dia para ver o detalhe diário ou numa ausência para editar</span>' +
      renderClearFiltersButton() +
      '  </div>' +
      renderActiveFiltersChipsOnly() +
      '  <div class="month-grid-wrap">' +
      '    <div class="month-weekdays">' + D.WEEKDAYS_MON_FULL.map(function (w) { return '<div>' + w + '</div>'; }).join('') + '</div>' +
      '    <div class="month-days">' + cellsHtml + '</div>' +
      '  </div>' +
      '</div>'
    );
  }

  function getMonthlySummaryData() {
    var d = D.parseISO(ui.anchorDate);
    var year = d.getFullYear();
    var month = d.getMonth();
    var totalDays = D.daysInMonth(year, month);
    var days = [];
    var snapshots = [];
    for (var day = 1; day <= totalDays; day++) {
      var iso = year + '-' + D.pad2(month + 1) + '-' + D.pad2(day);
      days.push(iso);
      snapshots.push(App.Store.getDaySnapshot(iso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason,
        filters: getActiveFilterObj()
      }));
    }
    return { year: year, month: month, days: days, snapshots: snapshots };
  }

  function renderMonthlySummaryView() {
    var data = getMonthlySummaryData();
    var today = D.todayISO();
    var numDays = data.days.length;
    var monthStart = data.days[0];
    var monthEnd = data.days[numDays - 1];
    var members = App.Store.filterMembers(getActiveFilterObj(), { start: monthStart, end: monthEnd });

    var headCols = data.days.map(function (iso, idx) {
      var snap = data.snapshots[idx];
      var cls = [];
      if (iso === today) cls.push('today');
      if (snap.holiday) cls.push('holiday');
      else if (snap.isWeekend) cls.push('weekend');
      var wd = D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)].slice(0, 1);
      var holMark = snap.holiday ? '<small title="' + App.escapeHtml(snap.holiday.name) + '">🇵🇹</small>' : '<small>' + wd + '</small>';
      return (
        '<th class="' + cls.join(' ') + '" title="' + App.escapeHtml(D.formatDatePT(iso) + (snap.holiday ? ' — ' + snap.holiday.name : '')) + '">' +
        '<button type="button" class="summary-day-btn" data-open-day="' + iso + '"><span>' + (idx + 1) + '</span>' + holMark + '</button>' +
        '</th>'
      );
    }).join('');

    function cellClass(snap, iso, extra) {
      var c = [];
      if (iso === today) c.push('today');
      if (snap.holiday) c.push('holiday');
      else if (snap.isWeekend) c.push('weekend');
      if (extra) c.push(extra);
      return c.length ? ' class="' + c.join(' ') + '"' : '';
    }

    function avg(sum) {
      return numDays > 0 ? D.formatNumberPT(Math.round((sum / numDays) * 10) / 10) : '0';
    }

    // Secção 1: Matriz interativa Pessoa × Dias
    var absByMemberDay = {};
    data.days.forEach(function (iso) {
      var dayAbs = App.Store.getAbsencesOnDay(iso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason
      });
      dayAbs.forEach(function (ab) {
        var key = ab.memberId + '|' + iso;
        if (!absByMemberDay[key]) absByMemberDay[key] = [];
        absByMemberDay[key].push(ab);
      });
    });

    var mpRes = buildCollapsibleGroupRows({
      members: members,
      refStart: data.days[0],
      refEnd: data.days[data.days.length - 1],
      groupBy: ui.monthlyGroupBy,
      collapsedMap: ui.monthlyCollapsed,
      toggleAttr: 'data-mp-toggle',
      colSpanFill: numDays,
      renderMemberRow: function (m) {
        var memberDisplay = App.formatMemberName(m);
        var canCreate = App.Store.Permissions.canCreateForMember(m.id);
        var dayCells = data.days.map(function (iso, idx) {
          var snap = data.snapshots[idx];
          if (!App.Store.isMemberActiveOnDate(m, iso)) {
            return '<td class="mp-cell outside-stay" data-tooltip="Fora do período de permanência">—</td>';
          }

          var tdCls = ['mp-cell'];
          if (iso === today) tdCls.push('today');
          if (snap.holiday) tdCls.push('holiday');
          else if (snap.isWeekend) tdCls.push('weekend');

          var mAbs = absByMemberDay[m.id + '|' + iso] || [];
          if (mAbs.length > 0) {
            var ab = mAbs[0];
            var rMeta = App.getReasonMeta(ab.reason);
            var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
            var sMeta = App.CONFIG.STATUSES[ab.status] || App.CONFIG.STATUSES.pendente;
            var badgeTxt = ab.status === 'pendente' ? '⏳' : (pMeta.short || rMeta.label.slice(0, 1).toUpperCase());
            var tipTxt = memberDisplay + ' · ' + D.formatDatePT(iso) + ' · ' + rMeta.label + ' (' + pMeta.label + ') · ' + sMeta.label + (mAbs.length > 1 ? ' (+' + (mAbs.length - 1) + ')' : '');
            return (
              '<td class="' + tdCls.join(' ') + '">' +
              '<span class="mp-absence-pill' + (ab.status === 'pendente' ? ' pending' : '') + '" ' +
              'data-absence-id="' + App.escapeHtml(ab.id) + '" ' +
              'data-tooltip="' + App.escapeHtml(tipTxt) + '" ' +
              'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';">' +
              App.escapeHtml(badgeTxt) +
              '</span></td>'
            );
          }

          var selectAttrs = '';
          if (canCreate) {
            tdCls.push('mp-selectable');
            selectAttrs = ' data-mp-member="' + App.escapeHtml(m.id) + '" data-mp-date="' + iso + '" data-tooltip="' + App.escapeHtml(memberDisplay + ' · ' + D.formatDatePT(iso) + ' — Clique ou arraste para registar ausência') + '"';
          }
          return '<td class="' + tdCls.join(' ') + '"' + selectAttrs + '></td>';
        }).join('');

        return (
          '<tr>' +
          '<td class="col-member">' + renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(m.category).short) + '</small></td>' +
          dayCells +
          '</tr>'
        );
      }
    });

    var toggleAllMpBtn = renderToggleAllGroupsButton('mp-toggle-all', mpRes);

    var personMatrixSection = (
      '<div class="card">' +
      '  <div class="card-header" style="margin-bottom:10px;">' +
      '    <div>' +
      '      <h3 class="card-title">Matriz Mensal por Pessoa</h3>' +
      '      <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Clique num quadrado ou arraste ao longo de vários dias numa linha para criar uma ausência. Clique num grupo para enrolar/desenrolar.</div>' +
      '    </div>' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <div class="segmented">' +
      '        <button type="button" class="segmented-btn' + (ui.monthlyGroupBy === 'sector' ? ' active' : '') + '" data-month-group="sector">Agrupar por Sector</button>' +
      '        <button type="button" class="segmented-btn' + (ui.monthlyGroupBy === 'category' ? ' active' : '') + '" data-month-group="category">Agrupar por Categoria</button>' +
      '      </div>' +
      toggleAllMpBtn +
      renderClearFiltersButton() +
      '    </div>' +
      '  </div>' +
      renderActiveFiltersChipsOnly() +
      '  <div class="summary-matrix-wrap"><table class="month-person-table">' +
      '    <thead><tr><th class="col-member">Pessoa</th>' + headCols + '</tr></thead>' +
      '    <tbody>' + (mpRes.rowsHtml || '<tr><td colspan="' + (numDays + 1) + '" class="empty-state">Sem membros para mostrar. Adicione elementos na aba Equipa ou ajuste os filtros.</td></tr>') + '</tbody>' +
      '  </table></div>' +
      '</div>'
    );

    // Secção 2: Matriz Anónima por Categoria (FTE)
    // Presentes por Categoria
    var presentCatRows = App.CONFIG.CATEGORIES.map(function (cat) {
      var sum = 0;
      var cells = data.snapshots.map(function (snap, idx) {
        var val = snap.categoryTotals[cat.id] ? snap.categoryTotals[cat.id].presentFTE : 0;
        sum += val;
        var catAlerts = snap.coverageAlerts.filter(function (al) { return al.category === cat.id; });
        var hasAlert = catAlerts.length > 0;
        var tipAttr = hasAlert
          ? ' title="' + App.escapeHtml('Alerta cobertura (' + cat.label + '): ' + catAlerts.map(function (al) {
              return 'Sector ' + al.sector + ' (' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
            }).join('; ')) + '"'
          : '';
        return '<td' + cellClass(snap, data.days[idx], hasAlert ? 'alert-cell' : '') + tipAttr + '>' + D.formatNumberPT(val) + (hasAlert ? ' ⚠' : '') + '</td>';
      }).join('');
      return '<tr><td class="col-cat"><span class="dot" style="background:' + cat.color + ';margin-right:6px;"></span>' + App.escapeHtml(cat.label) + '</td>' + cells + '<td class="num"><strong>' + avg(sum) + '</strong></td></tr>';
    }).join('');

    var sumTotalPresent = 0;
    var totalPresentRow = '<tr class="total-row"><td class="col-cat">Total Presentes (FTE)</td>' + data.snapshots.map(function (snap, idx) {
      sumTotalPresent += snap.totals.presentFTE;
      var totalAlerts = snap.coverageAlerts.filter(function (al) { return al.category === 'TOTAL'; });
      var catOnlyAlerts = snap.coverageAlerts.filter(function (al) { return al.category !== 'TOTAL'; });
      var clsExtra = '';
      var marker = '';
      var tipAttr = '';
      if (totalAlerts.length > 0) {
        clsExtra = 'alert-cell';
        marker = ' ⚠';
        tipAttr = ' title="' + App.escapeHtml('Alerta cobertura no Total: ' + totalAlerts.map(function (al) {
          return 'Sector ' + al.sector + ' (' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
        }).join('; ')) + '"';
      } else if (catOnlyAlerts.length > 0) {
        clsExtra = 'alert-cell-warn';
        marker = ' •';
        tipAttr = ' title="' + App.escapeHtml('Alerta de cobertura em categoria(s): ' + catOnlyAlerts.map(function (al) {
          return al.sector + ' ' + al.category + ' (' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
        }).join('; ')) + '"';
      }
      return '<td' + cellClass(snap, data.days[idx], clsExtra) + tipAttr + '>' + D.formatNumberPT(snap.totals.presentFTE) + marker + '</td>';
    }).join('') + '<td class="num">' + avg(sumTotalPresent) + '</td></tr>';

    // Ausentes por Categoria
    var absentCatRows = App.CONFIG.CATEGORIES.map(function (cat) {
      var sum = 0;
      var cells = data.snapshots.map(function (snap, idx) {
        var val = snap.categoryTotals[cat.id] ? snap.categoryTotals[cat.id].absentFTE : 0;
        sum += val;
        return '<td' + cellClass(snap, data.days[idx]) + '>' + (val > 0 ? D.formatNumberPT(val) : '<span style="color:var(--text-light);">0</span>') + '</td>';
      }).join('');
      return '<tr><td class="col-cat"><span class="dot" style="background:' + cat.color + ';margin-right:6px;"></span>' + App.escapeHtml(cat.label) + '</td>' + cells + '<td class="num"><strong>' + avg(sum) + '</strong></td></tr>';
    }).join('');

    var sumTotalAbsent = 0;
    var totalAbsentRow = '<tr class="total-row"><td class="col-cat">Total Ausentes (FTE)</td>' + data.snapshots.map(function (snap, idx) {
      sumTotalAbsent += snap.totals.absentFTE;
      return '<td' + cellClass(snap, data.days[idx]) + '>' + D.formatNumberPT(snap.totals.absentFTE) + '</td>';
    }).join('') + '<td class="num">' + avg(sumTotalAbsent) + '</td></tr>';

    var sumEffective = 0;
    var effectiveRow = '<tr><td class="col-cat"><strong>Efetivo no Período</strong></td>' + data.snapshots.map(function (snap, idx) {
      sumEffective += snap.totals.total;
      return '<td' + cellClass(snap, data.days[idx]) + '>' + snap.totals.total + '</td>';
    }).join('') + '<td class="num"><strong>' + avg(sumEffective) + '</strong></td></tr>';

    var sumRate = 0;
    var rateRow = '<tr><td class="col-cat"><strong>% Presença</strong></td>' + data.snapshots.map(function (snap, idx) {
      sumRate += snap.totals.presenceRate;
      return '<td' + cellClass(snap, data.days[idx]) + '>' + Math.round(snap.totals.presenceRate) + '%</td>';
    }).join('') + '<td class="num"><strong>' + Math.round(sumRate / Math.max(1, numDays)) + '%</strong></td></tr>';

    return (
      '<div class="stack-md">' +
      personMatrixSection +
      '  <div class="card-header" style="margin-bottom:0;">' +
      '    <div>' +
      '      <span style="font-size:13px;color:var(--text-muted);">Matriz mensal anónima por categoria (clique num dia para ver detalhe com nomes)</span>' +
      '      <div style="font-size:11.5px;color:var(--text-light);margin-top:2px;"><strong>⚠ Vermelho:</strong> alerta de cobertura mínima (na categoria ou no total) · <strong>• Âmbar no Total:</strong> alerta numa categoria específica</div>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="summary-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="summary-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="summary-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="summary-matrix-wrap"><table class="summary-matrix">' +
      '    <thead><tr><th class="col-cat">Categoria / Indicador</th>' + headCols + '<th>Média/Dia</th></tr></thead>' +
      '    <tbody>' +
      '      <tr class="group-row"><td colspan="' + (numDays + 2) + '"><span class="tip-label" data-tooltip="FTE (Full-Time Equivalent): dia completo vale 1,0 e meio-dia (Manhã ou Tarde) vale 0,5.">Presentes por Categoria (FTE)</span></td></tr>' +
      presentCatRows +
      totalPresentRow +
      '      <tr class="group-row"><td colspan="' + (numDays + 2) + '"><span class="tip-label" data-tooltip="FTE (Full-Time Equivalent): dia completo ausente vale 1,0 e meio-dia vale 0,5.">Ausentes por Categoria (FTE)</span></td></tr>' +
      absentCatRows +
      totalAbsentRow +
      '      <tr class="group-row"><td colspan="' + (numDays + 2) + '">Capacidade Diária</td></tr>' +
      effectiveRow +
      rateRow +
      '    </tbody>' +
      '  </table></div>' +
      '</div>'
    );
  }

  function renderWeeklyView() {
    var weekStart = D.startOfWeekISO(ui.anchorDate);
    var weekEnd = D.addDaysISO(weekStart, 6);
    var weekDays = D.eachDayBetween(weekStart, weekEnd);
    var members = App.Store.filterMembers(getActiveFilterObj(), { start: weekStart, end: weekEnd });
    var today = D.todayISO();

    var snapshots = {};
    weekDays.forEach(function (dayIso) {
      snapshots[dayIso] = App.Store.getDaySnapshot(dayIso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason,
        filters: getActiveFilterObj()
      });
    });

    var headerCols = weekDays.map(function (dayIso, idx) {
      var snap = snapshots[dayIso];
      var cls = dayIso === today ? ' style="color:var(--primary);background:var(--primary-soft);"' : '';
      var hol = snap.holiday ? '<br><small style="color:var(--holiday-text);">' + App.escapeHtml(snap.holiday.name) + '</small>' : '';
      return '<th' + cls + '><button type="button" class="btn btn-ghost btn-xs" data-open-day="' + dayIso + '">' + D.WEEKDAYS_MON_SHORT[idx] + ' ' + dayIso.slice(8, 10) + '/' + dayIso.slice(5, 7) + '</button>' + hol + '</th>';
    }).join('');

    var wkRes = buildCollapsibleGroupRows({
      members: members,
      refStart: weekDays[0],
      refEnd: weekDays[weekDays.length - 1],
      groupBy: ui.weeklyGroupBy,
      collapsedMap: ui.weeklyCollapsed,
      toggleAttr: 'data-wk-toggle',
      colSpanFill: 7,
      renderMemberRow: function (m) {
        var dayCells = weekDays.map(function (dayIso) {
          var snap = snapshots[dayIso];
          if (!App.Store.isMemberActiveOnDate(m, dayIso)) {
            return '<td class="week-cell outside-stay" title="Fora do período de permanência">Fora</td>';
          }
          var mAbs = App.Store.getAbsencesOnDay(dayIso, {
            includePending: ui.filters.includePending,
            reason: ui.filters.reason
          }).filter(function (a) { return a.memberId === m.id; });

          var tdCls = ['week-cell'];
          if (snap.holiday) tdCls.push('holiday');
          else if (snap.isWeekend) tdCls.push('weekend');

          if (mAbs.length > 0) {
            var chips = mAbs.map(function (ab) {
              var rMeta = App.getReasonMeta(ab.reason);
              var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
              return (
                '<div class="absence-chip' + (ab.status === 'pendente' ? ' pending' : '') + '" data-absence-id="' + App.escapeHtml(ab.id) + '" ' +
                'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';justify-content:center;">' +
                App.escapeHtml(rMeta.label) + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' ⏳' : '') +
                '</div>'
              );
            }).join('');
            return '<td class="' + tdCls.join(' ') + '">' + chips + '</td>';
          }

          var presentMark = snap.isWorkingDay
            ? '<span class="week-present-mark">Presente</span>'
            : '<span style="color:var(--text-light);font-size:11px;">—</span>';
          var canClick = App.Store.Permissions.canCreateForMember(m.id);
          return '<td class="' + tdCls.join(' ') + '"' + (canClick ? ' data-quick-add="' + dayIso + '" data-quick-member="' + App.escapeHtml(m.id) + '"' : '') + '>' + presentMark + '</td>';
        }).join('');

        return (
          '<tr>' +
          '<td class="col-member">' + renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(m.category) + '</small></td>' +
          dayCells +
          '</tr>'
        );
      }
    });

    var toggleAllWkBtn = renderToggleAllGroupsButton('wk-toggle-all', wkRes);

    var groupToggle = (
      '<div class="card-header" style="margin-bottom:0;">' +
      '  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '    <div class="segmented">' +
      '      <button type="button" class="segmented-btn' + (ui.weeklyGroupBy === 'sector' ? ' active' : '') + '" data-week-group="sector">Agrupar por Sector</button>' +
      '      <button type="button" class="segmented-btn' + (ui.weeklyGroupBy === 'category' ? ' active' : '') + '" data-week-group="category">Agrupar por Categoria</button>' +
      '    </div>' +
      toggleAllWkBtn +
      '  </div>' +
      '  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '    <span style="font-size:12px;color:var(--text-light);">Clique numa célula para registar ou consultar ausência</span>' +
      renderClearFiltersButton() +
      '  </div>' +
      '</div>' +
      renderActiveFiltersChipsOnly()
    );

    // Rodapé por Categoria (Presentes / Total em cada dia)
    var footerCells = weekDays.map(function (dayIso) {
      var snap = snapshots[dayIso];
      var lines = App.CONFIG.CATEGORIES.map(function (c) {
        var b = snap.categoryTotals[c.id];
        return '<div class="cat-mini-line"><span>' + App.escapeHtml(c.short) + '</span><strong>' + D.formatNumberPT(b.presentFTE) + '/' + b.total + '</strong></div>';
      }).join('');
      var alertHtml = snap.coverageAlerts.length > 0
        ? '<div style="margin-top:4px;color:var(--danger);font-weight:700;">⚠ ' + snap.coverageAlerts.length + ' alerta(s)</div>'
        : '';
      return '<td>' + lines + alertHtml + '</td>';
    }).join('');

    return (
      '<div class="stack-md">' +
      groupToggle +
      '<div class="week-table-wrap"><table class="week-table">' +
      '<thead><tr><th class="col-member">Membro</th>' + headerCols + '</tr></thead>' +
      '<tbody>' + (wkRes.rowsHtml || '<tr><td colspan="8" class="empty-state">Sem membros para mostrar.</td></tr>') + '</tbody>' +
      '<tfoot><tr class="week-footer-row"><td class="col-member"><strong>Presentes por Categoria</strong><br><small class="tip-label" style="color:var(--text-light);" data-tooltip="FTE (Full-Time Equivalent): presença em dia completo = 1,0; meio-dia (Manhã/Tarde) = 0,5.">Equivalente dia completo (FTE)</small></td>' + footerCells + '</tr></tfoot>' +
      '</table></div></div>'
    );
  }

  function renderDailyView() {
    var snap = App.Store.getDaySnapshot(ui.anchorDate, {
      includePending: ui.filters.includePending,
      reason: ui.filters.reason,
      filters: getActiveFilterObj()
    });

    var banners = [];
    if (App.Store.getCurrentUser().role === 'membro') {
      banners.push('<div class="banner banner-info"><div><strong>Perfil Membro Clássico:</strong> os cartões de KPI e a matriz Sector × Categoria mostram os totais agregados da equipa; as listas nominais apresentam apenas o seu próprio registo.</div></div>');
    }
    if (snap.holiday) {
      banners.push('<div class="banner banner-warning"><div><strong>Feriado em Portugal:</strong> ' + App.escapeHtml(snap.holiday.name) + ' (' + App.escapeHtml(snap.holiday.type) + ')</div></div>');
    } else if (snap.isWeekend) {
      banners.push('<div class="banner banner-info"><div><strong>Fim-de-semana</strong> — Sem alertas de cobertura mínima para dias não úteis.</div></div>');
    }

    if (snap.coverageAlerts.length > 0) {
      var alertItems = snap.coverageAlerts.map(function (al) {
        var catLbl = al.category === 'TOTAL' ? 'Total do sector' : al.category;
        return '<li>Sector <strong>' + App.escapeHtml(al.sector) + '</strong> (' + App.escapeHtml(catLbl) + '): <strong>' + D.formatNumberPT(al.actualPresent) + '</strong> presentes (mínimo exigido: ' + al.minPresent + ')</li>';
      }).join('');
      banners.push('<div class="banner banner-danger"><div><strong>⚠ Alertas de Cobertura Mínima neste dia:</strong><ul style="margin:6px 0 0 18px;padding:0;">' + alertItems + '</ul></div></div>');
    }

    // KPIs por Categoria
    var kpiCards = App.CONFIG.CATEGORIES.map(function (cat) {
      var b = snap.categoryTotals[cat.id];
      var pct = b.total > 0 ? Math.round((b.presentFTE / b.total) * 100) : 100;
      return (
        '<div class="kpi-card">' +
        '  <div class="kpi-label" style="display:flex;justify-content:space-between;"><span>' + App.escapeHtml(cat.label) + '</span><span class="dot" style="background:' + cat.color + '"></span></div>' +
        '  <div class="kpi-value">' + D.formatNumberPT(b.presentFTE) + ' <span style="font-size:15px;font-weight:500;color:var(--text-light);">/ ' + b.total + '</span></div>' +
        '  <div class="kpi-sub">Completos: ' + b.presentFull + ' · Parciais: ' + b.partial + ' · Ausentes: ' + b.absentFull + '</div>' +
        '  <div class="progress-track"><div class="progress-fill" style="width:' + pct + '%;background:' + cat.color + '"></div></div>' +
        '</div>'
      );
    }).join('');

    // Presentes por Categoria
    var presentBlocks = App.CONFIG.CATEGORIES.map(function (cat) {
      var list = snap.presentByCategory[cat.id] || [];
      var rows = list.length > 0 ? list.map(function (item) {
        var m = item.member;
        var sMeta = App.getSectorMeta(m.sector);
        var turnoBadge = item.absence
          ? '<span class="badge" style="background:#fef3c7;color:#92400e;">' + App.escapeHtml(item.presentTurno) + '</span>'
          : '<span class="badge" style="background:#dcfce7;color:#166534;">Dia completo</span>';
        return (
          '<div class="person-row">' +
          '  <div class="person-main">' +
          renderMemberLink(m) +
          '    <div class="person-meta"><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">Sector ' + App.escapeHtml(m.sector) + '</span>' + turnoBadge + '</div>' +
          '  </div>' +
          '</div>'
        );
      }).join('') : '<div style="padding:10px 12px;color:var(--text-light);font-size:12.5px;">Sem elementos presentes nesta categoria.</div>';

      return (
        '<div class="category-block">' +
        '  <div class="category-block-header"><span>' + App.escapeHtml(cat.label) + '</span><span>' + list.length + '</span></div>' +
        rows +
        '</div>'
      );
    }).join('');

    // Ausentes por Categoria
    var absentBlocks = App.CONFIG.CATEGORIES.map(function (cat) {
      var list = snap.absentByCategory[cat.id] || [];
      var rows = list.length > 0 ? list.map(function (item) {
        var m = item.member;
        var sMeta = App.getSectorMeta(m.sector);
        var absBadges = item.absences.map(function (ab) {
          var rMeta = App.getReasonMeta(ab.reason);
          var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
          return (
            '<button type="button" class="badge" data-absence-id="' + App.escapeHtml(ab.id) + '" style="border:1px solid ' + rMeta.color + ';background:' + rMeta.bg + ';color:' + rMeta.text + ';cursor:pointer;">' +
            App.escapeHtml(rMeta.label) + ' · ' + App.escapeHtml(pMeta.label) + (ab.status === 'pendente' ? ' (Pendente)' : '') +
            '</button>'
          );
        }).join(' ');
        return (
          '<div class="person-row">' +
          '  <div class="person-main">' +
          renderMemberLink(m) +
          '    <div class="person-meta"><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">Sector ' + App.escapeHtml(m.sector) + '</span>' + absBadges + '</div>' +
          '  </div>' +
          '</div>'
        );
      }).join('') : '<div style="padding:10px 12px;color:var(--text-light);font-size:12.5px;">Sem ausências nesta categoria.</div>';

      return (
        '<div class="category-block">' +
        '  <div class="category-block-header"><span>' + App.escapeHtml(cat.label) + '</span><span>' + list.length + '</span></div>' +
        rows +
        '</div>'
      );
    }).join('');

    // Matriz Sector x Categoria
    var matrixHeaders = App.CONFIG.CATEGORIES.map(function (c) { return '<th class="num">' + App.escapeHtml(c.short) + '</th>'; }).join('');
    var matrixRows = App.Store.Permissions.getVisibleSectors().map(function (s) {
      var row = snap.sectorMatrix[s.id];
      var cols = App.CONFIG.CATEGORIES.map(function (c) {
        var cell = row.byCategory[c.id];
        return '<td class="num">' + D.formatNumberPT(cell.presentFTE) + ' / ' + cell.total + '</td>';
      }).join('');
      return '<tr><td><strong>' + App.escapeHtml(s.label) + '</strong></td>' + cols + '<td class="num"><strong>' + D.formatNumberPT(row.presentFTE) + ' / ' + row.total + '</strong></td></tr>';
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card-header" style="margin-bottom:0;">' +
      '    <span style="font-size:12px;color:var(--text-light);">Detalhe diário de presenças e ausências</span>' +
      renderClearFiltersButton() +
      '  </div>' +
      renderActiveFiltersChipsOnly() +
      banners.join('') +
      '<div class="grid-5">' + kpiCards + '</div>' +
      '<div class="grid-2">' +
      '  <div class="card"><div class="card-header"><h3 class="card-title" style="color:var(--success);">Presentes por Categoria</h3><span class="badge" style="background:var(--success-soft);color:var(--banner-success-text);" data-tooltip="FTE (Full-Time Equivalent): dia completo = 1,0; meio-dia (Manhã/Tarde) = 0,5.">' + D.formatNumberPT(snap.totals.presentFTE) + ' FTE (' + snap.totals.presenceRate + '%)</span></div><div class="day-list-card">' + presentBlocks + '</div></div>' +
      '  <div class="card"><div class="card-header"><h3 class="card-title" style="color:var(--danger);">Ausentes por Categoria</h3><span class="badge" style="background:var(--danger-soft);color:var(--banner-danger-text);">' + (snap.totals.absentFull + snap.totals.partial) + ' pessoa(s)</span></div><div class="day-list-card">' + absentBlocks + '</div></div>' +
      '</div>' +
      '<div class="card">' +
      '  <div class="card-header"><h3 class="card-title">Resumo de Presenças: Sector × Categoria (Presentes / Total)</h3></div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Sector</th>' + matrixHeaders + '<th class="num">Total Sector</th></tr></thead><tbody>' + matrixRows + '</tbody></table></div>' +
      '</div>' +
      '</div>'
    );
  }

  function getFilteredListRecords() {
    var state = App.Store.getState();
    var members = App.Store.filterMembers(getActiveFilterObj());
    var mMap = {};
    members.forEach(function (m) { mMap[m.id] = m; });
    var q = ui.listSearch.trim().toLowerCase();
    var customHolidays = state.settings.customHolidays || [];
    var anchorYear = D.parseISO(ui.anchorDate).getFullYear();
    var yearStart = anchorYear + '-01-01';
    var yearEnd = anchorYear + '-12-31';

    var list = state.absences.filter(function (a) {
      var m = mMap[a.memberId];
      if (!m) return false;
      if (ui.listYearScope === 'year' && (a.endDate < yearStart || a.startDate > yearEnd)) return false;
      if (!ui.filters.includePending && a.status === 'pendente') return false;
      if (ui.filters.reason !== 'ALL' && a.reason !== ui.filters.reason) return false;
      if (q) {
        var hay = (App.formatMemberName(m) + ' ' + m.sector + ' ' + m.category + ' ' + a.reason + ' ' + (a.notes || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).map(function (a) {
      var m = mMap[a.memberId];
      var calc = D.calculateAbsenceDays(a, customHolidays);
      return { absence: a, member: m, calc: calc };
    });

    var dir = ui.listSortDir === 'desc' ? -1 : 1;
    list.sort(function (x, y) {
      var va, vb;
      switch (ui.listSortBy) {
        case 'member': va = App.formatMemberName(x.member); vb = App.formatMemberName(y.member); break;
        case 'sector': va = x.member.sector; vb = y.member.sector; break;
        case 'category': va = x.member.category; vb = y.member.category; break;
        case 'reason': va = x.absence.reason; vb = y.absence.reason; break;
        case 'status': va = x.absence.status; vb = y.absence.status; break;
        case 'workingDays': return (x.calc.workingDays - y.calc.workingDays) * dir;
        case 'endDate': va = x.absence.endDate; vb = y.absence.endDate; break;
        default: va = x.absence.startDate; vb = y.absence.startDate;
      }
      return String(va).localeCompare(String(vb), 'pt') * dir;
    });

    return list;
  }

  function renderListView() {
    var rowsData = getFilteredListRecords();
    var listYear = D.parseISO(ui.anchorDate).getFullYear();

    function thSort(key, label, isNum) {
      var arrow = ui.listSortBy === key ? (ui.listSortDir === 'asc' ? ' ▲' : ' ▼') : '';
      return '<th class="sortable' + (isNum ? ' num' : '') + '" data-sort-col="' + key + '">' + App.escapeHtml(label + arrow) + '</th>';
    }

    var rowsHtml = rowsData.map(function (item) {
      var a = item.absence;
      var m = item.member;
      var rMeta = App.getReasonMeta(a.reason);
      var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
      var sMeta = App.CONFIG.STATUSES[a.status] || App.CONFIG.STATUSES.pendente;
      var canApprove = App.Store.Permissions.canApproveAbsence(a);
      var canEdit = App.Store.Permissions.canEditAbsence(a);

      return (
        '<tr>' +
        '<td>' + D.formatDatePT(a.startDate) + '</td>' +
        '<td>' + D.formatDatePT(a.endDate) + '</td>' +
        '<td>' + renderMemberLink(m) + '</td>' +
        '<td>' + App.escapeHtml(m.sector) + '</td>' +
        '<td>' + App.escapeHtml(m.category) + '</td>' +
        '<td><span class="badge" style="background:' + rMeta.bg + ';color:' + rMeta.text + ';">' + App.escapeHtml(rMeta.label) + '</span></td>' +
        '<td>' + App.escapeHtml(pMeta.label) + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(item.calc.workingDays) + '</strong></td>' +
        '<td><span class="badge badge-status-' + App.escapeHtml(a.status) + '">' + App.escapeHtml(sMeta.label) + '</span></td>' +
        '<td class="no-print" style="white-space:nowrap;">' +
        '  <button type="button" class="btn btn-secondary btn-xs" data-absence-id="' + App.escapeHtml(a.id) + '">' + (canEdit ? 'Editar' : 'Ver') + '</button>' +
        (canApprove ? ' <button type="button" class="btn btn-success btn-xs" data-quick-approve="' + App.escapeHtml(a.id) + '">Aprovar</button>' : '') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card">' +
      '    <div class="card-header">' +
      '      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '        <input type="search" class="input" id="list-search" placeholder="Pesquisar pessoa, sector, razão ou nota..." value="' + App.escapeHtml(ui.listSearch) + '" style="min-width:260px;" />' +
      '        <select class="input-select" id="list-year-scope" aria-label="Âmbito de anos">' +
      '          <option value="all"' + (ui.listYearScope === 'all' ? ' selected' : '') + '>Todos os anos</option>' +
      '          <option value="year"' + (ui.listYearScope === 'year' ? ' selected' : '') + '>Apenas ' + listYear + '</option>' +
      '        </select>' +
      '        <span style="font-size:12.5px;color:var(--text-light);">' + rowsData.length + ' registo(s)</span>' +
      renderClearFiltersButton() +
      '      </div>' +
      '      <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="list-export-csv">Exportar CSV</button>' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="list-export-xlsx">Exportar XLSX</button>' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="list-export-ics" title="Exportar ausências filtradas para Outlook / Google Calendar (.ics)">Exportar .ICS</button>' +
      '        <button type="button" class="btn btn-primary btn-sm" id="list-export-pdf">Exportar PDF</button>' +
      '      </div>' +
      '    </div>' +
      renderActiveFiltersChipsOnly() +
      '    <div class="table-wrap"><table class="data-table"><thead><tr>' +
      thSort('startDate', 'Início') +
      thSort('endDate', 'Fim') +
      thSort('member', 'Pessoa') +
      thSort('sector', 'Sector') +
      thSort('category', 'Categoria') +
      thSort('reason', 'Razão') +
      '<th>Período</th>' +
      thSort('workingDays', 'Dias Úteis', true) +
      thSort('status', 'Estado') +
      '<th class="no-print">Ações</th>' +
      '</tr></thead><tbody>' +
      (rowsHtml || '<tr><td colspan="10" class="empty-state">Sem ausências para os critérios selecionados.</td></tr>') +
      '</tbody></table></div>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderUpcomingAlertsPanel() {
    if (!App.Store || typeof App.Store.getUpcomingAlerts !== 'function') return '';
    var alerts = App.Store.getUpcomingAlerts({ evalDaysAhead: 30, covDaysAhead: 14 });
    var totalCount = alerts.pendingApprovals.length + alerts.upcomingEvaluations.length + alerts.upcomingCoverageAlerts.length;
    if (totalCount === 0) return '';

    var summaryParts = [];
    if (alerts.pendingApprovals.length > 0) summaryParts.push(alerts.pendingApprovals.length + ' pedido(s) pendente(s)');
    if (alerts.upcomingCoverageAlerts.length > 0) summaryParts.push(alerts.upcomingCoverageAlerts.length + ' alerta(s) cobertura (14d)');
    if (alerts.upcomingEvaluations.length > 0) summaryParts.push(alerts.upcomingEvaluations.length + ' avaliação(ões) (30d)');

    var bodyHtml = '';
    if (!ui.alertsCollapsed) {
      var pills = [];
      if (alerts.pendingApprovals.length > 0) {
        pills.push(
          '<button type="button" class="alert-pill-btn warn" data-jump-route="aprovacoes">' +
          '⏳ <strong>' + alerts.pendingApprovals.length + '</strong> pedido(s) para aprovar' +
          '</button>'
        );
      }
      alerts.upcomingCoverageAlerts.slice(0, 6).forEach(function (al) {
        var catLbl = al.category === 'TOTAL' ? 'Total' : (App.getCategoryMeta(al.category).short || al.category);
        pills.push(
          '<button type="button" class="alert-pill-btn danger" data-open-day="' + App.escapeHtml(al.date) + '" title="Ver detalhe diário">' +
          '⚠ ' + D.formatDatePT(al.date) + ' · ' + App.escapeHtml(al.sector) + ' (' + App.escapeHtml(catLbl) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')' +
          '</button>'
        );
      });
      if (alerts.upcomingCoverageAlerts.length > 6) {
        pills.push('<span style="font-size:11.5px;color:var(--text-light);">+' + (alerts.upcomingCoverageAlerts.length - 6) + ' alerta(s)</span>');
      }
      alerts.upcomingEvaluations.slice(0, 4).forEach(function (ev) {
        var m = App.Store.getMemberById(ev.memberId);
        var isStu = ev.evaluationKind === 'student' || App.isStudentMember(m);
        var mName = m ? App.formatMemberName(m) : (isStu ? 'Aluno' : 'Interno');
        var jumpAttr = isStu ? 'data-jump-student-evals="1"' : 'data-jump-intern-evals="1"';
        var titleAttr = isStu ? 'Abrir avaliações de alunos' : 'Abrir avaliações de internos';
        pills.push(
          '<button type="button" class="alert-pill-btn info" ' + jumpAttr + ' title="' + titleAttr + '">' +
          '📅 ' + D.formatDatePT(ev.evaluationDate) + ' · ' + App.escapeHtml(mName) + (isStu ? ' (Aluno)' : '') +
          '</button>'
        );
      });
      bodyHtml = '<div class="alerts-panel-body">' + pills.join('') + '</div>';
    }

    return (
      '<div class="alerts-panel no-print" id="upcoming-alerts-panel">' +
      '  <div class="alerts-panel-head" id="btn-toggle-alerts-panel" role="button" tabindex="0" aria-expanded="' + (!ui.alertsCollapsed ? 'true' : 'false') + '">' +
      '    <div><span class="mp-group-chevron">' + (ui.alertsCollapsed ? '▸' : '▾') + '</span> <strong>Avisos Próximos:</strong> <span>' + App.escapeHtml(summaryParts.join(' · ')) + '</span></div>' +
      '    <small style="color:var(--text-light);">' + (ui.alertsCollapsed ? 'Mostrar' : 'Ocultar') + '</small>' +
      '  </div>' +
      bodyHtml +
      '</div>'
    );
  }

  function render() {
    saveCalendarPrefs();
    var bodyHtml = '';
    if (ui.subView === 'anual') bodyHtml = renderAnnualView();
    else if (ui.subView === 'mensal') bodyHtml = renderMonthlyView();
    else if (ui.subView === 'mensal_resumo') bodyHtml = renderMonthlySummaryView();
    else if (ui.subView === 'semanal') bodyHtml = renderWeeklyView();
    else if (ui.subView === 'diario') bodyHtml = renderDailyView();
    else bodyHtml = renderListView();

    return '<div class="stack-md">' + renderToolbar() + renderUpcomingAlertsPanel() + bodyHtml + '</div>';
  }

  function navigatePeriod(delta) {
    if (ui.subView === 'anual' || ui.subView === 'lista') {
      ui.anchorDate = D.addMonthsISO(ui.anchorDate, delta * 12);
      if (ui.subView === 'lista') {
        ui.listYearScope = 'year';
        saveCalendarPrefs();
      }
    } else if (ui.subView === 'mensal' || ui.subView === 'mensal_resumo') {
      ui.anchorDate = D.addMonthsISO(ui.anchorDate, delta);
    } else if (ui.subView === 'semanal') {
      ui.anchorDate = D.addDaysISO(ui.anchorDate, delta * 7);
    } else {
      ui.anchorDate = D.addDaysISO(ui.anchorDate, delta);
    }
  }

  function bindGroupToggleControls(container, rerender, attrName, toggleAllId, collapsedMap) {
    container.querySelectorAll('[' + attrName + ']').forEach(function (row) {
      function toggleGroup() {
        var key = row.getAttribute(attrName);
        if (!key) return;
        collapsedMap[key] = !collapsedMap[key];
        saveCalendarPrefs();
        rerender();
      }
      row.addEventListener('click', toggleGroup);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleGroup();
        }
      });
    });

    var toggleAll = container.querySelector('#' + toggleAllId);
    if (toggleAll) {
      toggleAll.addEventListener('click', function () {
        var expandAll = toggleAll.getAttribute('data-all-collapsed') === '1';
        var tKeys = [];
        var sKeys = [];
        try { tKeys = JSON.parse(toggleAll.getAttribute('data-top-keys') || '[]'); } catch (e) {}
        try { sKeys = JSON.parse(toggleAll.getAttribute('data-sub-keys') || '[]'); } catch (e) {}
        if (expandAll) {
          tKeys.forEach(function (k) { collapsedMap[k] = false; });
          sKeys.forEach(function (k) { collapsedMap[k] = false; });
        } else {
          tKeys.forEach(function (k) { collapsedMap[k] = true; });
        }
        saveCalendarPrefs();
        rerender();
      });
    }
  }

  function bind(container, rerender) {
    container.querySelectorAll('[data-subview]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.subView = btn.getAttribute('data-subview');
        saveCalendarPrefs();
        rerender();
      });
    });

    var toggleAlertsBtn = container.querySelector('#btn-toggle-alerts-panel');
    if (toggleAlertsBtn) {
      function toggleAlertsPanel() {
        ui.alertsCollapsed = !ui.alertsCollapsed;
        saveCalendarPrefs();
        rerender();
      }
      toggleAlertsBtn.addEventListener('click', toggleAlertsPanel);
      toggleAlertsBtn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleAlertsPanel();
        }
      });
    }

    container.querySelectorAll('[data-jump-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Router.navigate(btn.getAttribute('data-jump-route'));
      });
    });

    container.querySelectorAll('[data-jump-intern-evals]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (App.Views && App.Views.Interns && App.Views.Interns.setSubTab) {
          App.Views.Interns.setSubTab('avaliacoes');
        }
        App.Router.navigate('internos');
      });
    });

    container.querySelectorAll('[data-jump-student-evals]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (App.Views && App.Views.Students && App.Views.Students.setSubTab) {
          App.Views.Students.setSubTab('avaliacoes');
        }
        App.Router.navigate('alunos');
      });
    });

    var prev = container.querySelector('#cal-prev');
    var next = container.querySelector('#cal-next');
    var todayBtn = container.querySelector('#cal-today');
    var picker = container.querySelector('#cal-date-picker');
    if (prev) prev.addEventListener('click', function () { navigatePeriod(-1); rerender(); });
    if (next) next.addEventListener('click', function () { navigatePeriod(1); rerender(); });
    if (todayBtn) todayBtn.addEventListener('click', function () { ui.anchorDate = D.todayISO(); rerender(); });
    if (picker) picker.addEventListener('change', function () { if (picker.value) { ui.anchorDate = picker.value; rerender(); } });

    function areaSectorIds(key) {
      return App.Store.Permissions.getVisibleSectors().filter(function (s) {
        return key === 'ALL' || App.getSectorGroupKey(s.id) === key;
      }).map(function (s) { return s.id; });
    }
    container.querySelectorAll('[data-cal-area]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.calArea = btn.getAttribute('data-cal-area');
        ui.filters.sectors = areaSectorIds(ui.calArea);
        rerender();
      });
    });
    var secToggle = container.querySelector('#flt-sec-toggle');
    if (secToggle) {
      secToggle.addEventListener('click', function () { ui.showSectorPills = !ui.showSectorPills; rerender(); });
    }
    var secAll = container.querySelector('#flt-sec-all');
    if (secAll) {
      secAll.addEventListener('change', function () {
        ui.filters.sectors = secAll.checked ? areaSectorIds(ui.calArea) : [];
        rerender();
      });
    }
    container.querySelectorAll('.flt-sec-box').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var next = [];
        container.querySelectorAll('.flt-sec-box').forEach(function (box) {
          if (box.checked) next.push(box.value);
        });
        ui.filters.sectors = next;
        rerender();
      });
    });

    var fltCat = container.querySelector('#flt-category');
    var fltMem = container.querySelector('#flt-member');
    var fltReason = container.querySelector('#flt-reason');
    var fltPending = container.querySelector('#flt-pending');
    var fltReset = container.querySelector('#flt-reset');

    if (fltCat) fltCat.addEventListener('change', function () { ui.filters.category = fltCat.value; rerender(); });
    if (fltMem) fltMem.addEventListener('change', function () { ui.filters.memberId = fltMem.value; rerender(); });
    if (fltReason) fltReason.addEventListener('change', function () { ui.filters.reason = fltReason.value; rerender(); });
    if (fltPending) fltPending.addEventListener('change', function () { ui.filters.includePending = fltPending.checked; rerender(); });
    if (fltReset) fltReset.addEventListener('click', function () {
      resetAllFilters();
      rerender();
    });

    container.querySelectorAll('[data-clear-filters="all"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        resetAllFilters();
        rerender();
      });
    });

    container.querySelectorAll('[data-clear-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        clearSingleFilter(btn.getAttribute('data-clear-filter'));
        rerender();
      });
    });

    container.querySelectorAll('[data-annual-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.annualMode = btn.getAttribute('data-annual-mode');
        saveCalendarPrefs();
        rerender();
      });
    });

    container.querySelectorAll('[data-week-group]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.weeklyGroupBy = btn.getAttribute('data-week-group');
        saveCalendarPrefs();
        rerender();
      });
    });

    container.querySelectorAll('[data-month-group]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.monthlyGroupBy = btn.getAttribute('data-month-group');
        saveCalendarPrefs();
        rerender();
      });
    });

    bindGroupToggleControls(container, rerender, 'data-mp-toggle', 'mp-toggle-all', ui.monthlyCollapsed);
    bindGroupToggleControls(container, rerender, 'data-wk-toggle', 'wk-toggle-all', ui.weeklyCollapsed);

    if (activeDragMouseUp) {
      document.removeEventListener('mouseup', activeDragMouseUp);
      activeDragMouseUp = null;
    }

    var mpTable = container.querySelector('.month-person-table');
    if (mpTable) {
      var dragState = null;

      function clearMpSelection() {
        mpTable.querySelectorAll('.mp-cell.mp-selecting').forEach(function (td) {
          td.classList.remove('mp-selecting');
        });
      }

      function highlightMpSelection(memberId, aIso, bIso) {
        var s = aIso <= bIso ? aIso : bIso;
        var e = aIso <= bIso ? bIso : aIso;
        mpTable.querySelectorAll('.mp-cell.mp-selectable[data-mp-member]').forEach(function (td) {
          if (td.getAttribute('data-mp-member') !== memberId) {
            td.classList.remove('mp-selecting');
            return;
          }
          var d = td.getAttribute('data-mp-date');
          td.classList.toggle('mp-selecting', d >= s && d <= e);
        });
      }

      mpTable.querySelectorAll('[data-absence-id]').forEach(function (pill) {
        pill.addEventListener('mousedown', function (e) {
          e.stopPropagation();
        });
      });

      mpTable.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        if (e.target && e.target.closest && e.target.closest('[data-absence-id]')) return;
        var cell = e.target && e.target.closest ? e.target.closest('.mp-cell.mp-selectable') : null;
        if (!cell) return;
        e.preventDefault();
        var memberId = cell.getAttribute('data-mp-member');
        var iso = cell.getAttribute('data-mp-date');
        dragState = { memberId: memberId, startDate: iso, endDate: iso };
        highlightMpSelection(memberId, iso, iso);
      });

      mpTable.addEventListener('mouseover', function (e) {
        if (!dragState) return;
        var cell = e.target && e.target.closest ? e.target.closest('.mp-cell.mp-selectable') : null;
        if (!cell) return;
        if (cell.getAttribute('data-mp-member') !== dragState.memberId) return;
        var iso = cell.getAttribute('data-mp-date');
        if (iso && iso !== dragState.endDate) {
          dragState.endDate = iso;
          highlightMpSelection(dragState.memberId, dragState.startDate, dragState.endDate);
        }
      });

      activeDragMouseUp = function () {
        if (!dragState) return;
        var finalState = dragState;
        dragState = null;
        clearMpSelection();
        var s = finalState.startDate <= finalState.endDate ? finalState.startDate : finalState.endDate;
        var e = finalState.startDate <= finalState.endDate ? finalState.endDate : finalState.startDate;
        App.Modals.openAbsenceModal({ memberId: finalState.memberId, startDate: s, endDate: e });
      };
      document.addEventListener('mouseup', activeDragMouseUp);
    }

    container.querySelectorAll('[data-open-day]').forEach(function (el) {
      el.addEventListener('click', function () {
        ui.anchorDate = el.getAttribute('data-open-day');
        ui.subView = 'diario';
        saveCalendarPrefs();
        rerender();
      });
    });

    container.querySelectorAll('[data-open-month]').forEach(function (el) {
      el.addEventListener('click', function () {
        ui.anchorDate = el.getAttribute('data-open-month');
        ui.subView = 'mensal';
        saveCalendarPrefs();
        rerender();
      });
    });

    container.querySelectorAll('[data-open-member-list]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        openMemberInList(el.getAttribute('data-open-member-list'));
        rerender();
      });
    });

    container.querySelectorAll('[data-absence-id]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        App.Modals.openAbsenceModal({ absenceId: el.getAttribute('data-absence-id') });
      });
    });

    container.querySelectorAll('[data-quick-add]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var iso = el.getAttribute('data-quick-add');
        var memberId = el.getAttribute('data-quick-member') || null;
        App.Modals.openAbsenceModal({ startDate: iso, endDate: iso, memberId: memberId });
      });
    });

    container.querySelectorAll('[data-quick-approve]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        try {
          await App.Store.decideAbsence(btn.getAttribute('data-quick-approve'), 'aprovada', '');
          App.UI.toast('Ausência aprovada.', 'success');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var searchEl = container.querySelector('#list-search');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        ui.listSearch = searchEl.value;
        rerender();
        var refocused = document.getElementById('list-search');
        if (refocused) {
          refocused.focus();
          refocused.setSelectionRange(refocused.value.length, refocused.value.length);
        }
      });
    }

    var yearScopeEl = container.querySelector('#list-year-scope');
    if (yearScopeEl) {
      yearScopeEl.addEventListener('change', function () {
        ui.listYearScope = yearScopeEl.value === 'year' ? 'year' : 'all';
        saveCalendarPrefs();
        rerender();
      });
    }

    container.querySelectorAll('[data-sort-col]').forEach(function (th) {
      th.addEventListener('click', function () {
        var col = th.getAttribute('data-sort-col');
        if (ui.listSortBy === col) ui.listSortDir = ui.listSortDir === 'asc' ? 'desc' : 'asc';
        else { ui.listSortBy = col; ui.listSortDir = 'asc'; }
        rerender();
      });
    });

    var exportBtn = container.querySelector('#list-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        var data = getFilteredListRecords();
        var headers = ['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', 'Razão', 'Período', 'Dias Úteis', 'Estado', 'Observações'];
        var rows = data.map(function (it) {
          var pMeta = App.CONFIG.PERIODS[it.absence.period] || App.CONFIG.PERIODS.full;
          var sMeta = App.CONFIG.STATUSES[it.absence.status] || App.CONFIG.STATUSES.pendente;
          return [
            D.formatDatePT(it.absence.startDate),
            D.formatDatePT(it.absence.endDate),
            App.formatMemberName(it.member),
            it.member.sector,
            it.member.category,
            it.absence.reason,
            pMeta.label,
            D.formatNumberPT(it.calc.workingDays),
            sMeta.label,
            it.absence.notes || ''
          ];
        });
        App.Store.exportCSV('ausencias_equipa.csv', headers, rows);
        App.UI.toast('Ficheiro CSV exportado.', 'success');
      });
    }

    function runCurrentViewPDF() {
      var opts = {
        filters: getActiveFilterObj(),
        reason: ui.filters.reason,
        includePending: ui.filters.includePending
      };
      var d = D.parseISO(ui.anchorDate);
      try {
        if (ui.subView === 'anual') {
          App.PdfExport.exportAnnualPDF(d.getFullYear(), opts);
        } else if (ui.subView === 'mensal') {
          App.PdfExport.exportMonthlyPDF(d.getFullYear(), d.getMonth(), opts);
        } else if (ui.subView === 'mensal_resumo') {
          opts.groupBy = ui.monthlyGroupBy;
          App.PdfExport.exportMonthlySummaryPDF(getMonthlySummaryData(), opts);
        } else if (ui.subView === 'semanal') {
          App.PdfExport.exportWeeklyPDF(D.startOfWeekISO(ui.anchorDate), ui.weeklyGroupBy, opts);
        } else if (ui.subView === 'diario') {
          App.PdfExport.exportDailyPDF(ui.anchorDate, opts);
        } else {
          App.PdfExport.exportListPDF(getFilteredListRecords(), opts);
        }
        App.UI.toast('PDF gerado com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
      }
    }

    var calPdfBtn = container.querySelector('#cal-export-pdf');
    if (calPdfBtn) calPdfBtn.addEventListener('click', runCurrentViewPDF);

    var listXlsxBtn = container.querySelector('#list-export-xlsx');
    if (listXlsxBtn) {
      listXlsxBtn.addEventListener('click', async function () {
        try {
          var activeSec = getNormalizedSectorsFilter();
          var visibleIds = getVisibleSectorIds();
          var summary = 'Sectores: ' + (visibleIds.length === 1 ? visibleIds[0] : (activeSec.length === visibleIds.length ? 'Todos' : activeSec.join(', ')));
          await App.XlsxExport.exportListXLSX(getFilteredListRecords(), summary);
          App.UI.toast('Ficheiro XLSX exportado.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var listPdfBtn = container.querySelector('#list-export-pdf');
    if (listPdfBtn) listPdfBtn.addEventListener('click', runCurrentViewPDF);

    var listIcsBtn = container.querySelector('#list-export-ics');
    if (listIcsBtn) {
      listIcsBtn.addEventListener('click', function () {
        try {
          var recs = getFilteredListRecords();
          if (recs.length === 0) {
            App.UI.toast('Sem ausências filtradas para exportar.', 'warning');
            return;
          }
          App.IcsExport.exportAbsencesICS(recs, 'ausencias_equipa_' + D.todayISO() + '.ics');
          App.UI.toast('Calendário .ICS exportado (' + recs.length + ' evento(s)).', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar .ICS: ' + err.message, 'error');
        }
      });
    }

    var sumExportBtn = container.querySelector('#summary-export-csv');
    if (sumExportBtn) {
      sumExportBtn.addEventListener('click', function () {
        var sData = getMonthlySummaryData();
        var headers = ['Grupo / Categoria'].concat(sData.days.map(function (iso) { return D.formatDatePT(iso); }));
        var rows = [];
        App.CONFIG.CATEGORIES.forEach(function (cat) {
          rows.push(['Presentes - ' + cat.label].concat(sData.snapshots.map(function (sn) {
            return D.formatNumberPT(sn.categoryTotals[cat.id].presentFTE);
          })));
        });
        rows.push(['Total Presentes (FTE)'].concat(sData.snapshots.map(function (sn) { return D.formatNumberPT(sn.totals.presentFTE); })));
        App.CONFIG.CATEGORIES.forEach(function (cat) {
          rows.push(['Ausentes - ' + cat.label].concat(sData.snapshots.map(function (sn) {
            return D.formatNumberPT(sn.categoryTotals[cat.id].absentFTE);
          })));
        });
        rows.push(['Total Ausentes (FTE)'].concat(sData.snapshots.map(function (sn) { return D.formatNumberPT(sn.totals.absentFTE); })));
        rows.push(['Efetivo no Período'].concat(sData.snapshots.map(function (sn) { return sn.totals.total; })));
        rows.push(['% Presença'].concat(sData.snapshots.map(function (sn) { return Math.round(sn.totals.presenceRate) + '%'; })));
        App.Store.exportCSV('resumo_mensal_' + sData.year + '_' + D.pad2(sData.month + 1) + '.csv', headers, rows);
        App.UI.toast('Matriz mensal exportada para CSV.', 'success');
      });
    }

    var sumXlsxBtn = container.querySelector('#summary-export-xlsx');
    if (sumXlsxBtn) {
      sumXlsxBtn.addEventListener('click', async function () {
        try {
          var sData = getMonthlySummaryData();
          var activeSecSum = getNormalizedSectorsFilter();
          var visibleIdsSum = getVisibleSectorIds();
          var summary = 'Sectores: ' + (visibleIdsSum.length === 1 ? visibleIdsSum[0] : (activeSecSum.length === visibleIdsSum.length ? 'Todos' : activeSecSum.join(', ')));
          await App.XlsxExport.exportMonthlySummaryXLSX(sData, summary, {
            groupBy: ui.monthlyGroupBy,
            filters: getActiveFilterObj(),
            reason: ui.filters.reason,
            includePending: ui.filters.includePending
          });
          App.UI.toast('Matriz mensal exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var sumPdfBtn = container.querySelector('#summary-export-pdf');
    if (sumPdfBtn) sumPdfBtn.addEventListener('click', runCurrentViewPDF);
  }

  App.Views = App.Views || {};
  App.Views.Calendars = {
    render: render,
    bind: bind,
    openDay: function (isoDate) {
      ui.anchorDate = isoDate;
      ui.subView = 'diario';
      saveCalendarPrefs();
    },
    setSubView: function (sub) {
      ui.subView = sub;
      saveCalendarPrefs();
    },
    openMemberList: function (memberId) {
      openMemberInList(memberId);
    }
  };
})(window);
