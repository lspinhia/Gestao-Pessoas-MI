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
    monthlyTab: 'nominal', // 'nominal' | 'agregada' | 'anual' (Mensal Resumo)
    aggLevels: ['area', 'sector', 'category'], // níveis das matrizes agregadas (mensal e anual)
    aggCollapsed: {},
    aggExportNames: false, // incluir nomes nas exportações das matrizes agregadas
    nominalLevels: ['area', 'sector', 'category'], // níveis da Matriz Mensal Nominal
    nominalCollapsed: {},
    dailyLevels: ['category', 'sector', ''], // agrupamento das caixas Presentes/Ausentes da vista Diário
    dailyCollapsed: {},
    monthlyCollapsed: {},
    weeklyCollapsed: {},
    alertsCollapsed: false,
    listYearScope: 'all', // 'all' | 'year'
    anchorDate: D.todayISO(),
    calArea: 'ALL', // 'ALL' | 'A'..'D' | 'DIR'
    knownSectors: ALL_SECTOR_IDS.slice(), // enfermarias que o filtro guardado já conhece (v2.29.0)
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
      if (parsed.monthlyTab === 'nominal' || parsed.monthlyTab === 'agregada' || parsed.monthlyTab === 'anual') ui.monthlyTab = parsed.monthlyTab;
      if (Array.isArray(parsed.aggLevels)) ui.aggLevels = App.Matrix.sanitizeLevels(parsed.aggLevels);
      if (Array.isArray(parsed.nominalLevels)) ui.nominalLevels = App.Matrix.sanitizeLevels(parsed.nominalLevels);
      if (isPlainObject(parsed.aggCollapsed)) ui.aggCollapsed = sanitizeCollapsedMap(parsed.aggCollapsed);
      ui.aggExportNames = parsed.aggExportNames === true;
      if (isPlainObject(parsed.nominalCollapsed)) ui.nominalCollapsed = sanitizeCollapsedMap(parsed.nominalCollapsed);
      if (Array.isArray(parsed.dailyLevels) && parsed.dailyLevels.length === 3 && parsed.dailyLevels.every(function (x) { return ['', 'area', 'sector', 'category'].indexOf(x) >= 0; }) && parsed.dailyLevels[0]) {
        ui.dailyLevels = parsed.dailyLevels.slice();
      }
      if (isPlainObject(parsed.dailyCollapsed)) ui.dailyCollapsed = sanitizeCollapsedMap(parsed.dailyCollapsed);
      if (parsed.listYearScope === 'all' || parsed.listYearScope === 'year') ui.listYearScope = parsed.listYearScope;
      if (typeof parsed.alertsCollapsed === 'boolean') ui.alertsCollapsed = parsed.alertsCollapsed;
      if (isPlainObject(parsed.monthlyCollapsed)) ui.monthlyCollapsed = sanitizeCollapsedMap(parsed.monthlyCollapsed);
      if (isPlainObject(parsed.weeklyCollapsed)) ui.weeklyCollapsed = sanitizeCollapsedMap(parsed.weeklyCollapsed);
      if (typeof parsed.calArea === 'string' && /^(ALL|[A-Z0-9]{1,3})$/.test(parsed.calArea)) ui.calArea = parsed.calArea;
      if (typeof parsed.showSectorPills === 'boolean') ui.showSectorPills = parsed.showSectorPills;
      if (Array.isArray(parsed.sectors) && parsed.sectors.length) {
        ui.filters.sectors = parsed.sectors.filter(function (x) { return typeof x === 'string'; });
        if (Array.isArray(parsed.knownSectors)) ui.knownSectors = parsed.knownSectors.filter(function (x) { return typeof x === 'string'; });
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
        monthlyTab: ui.monthlyTab,
        aggLevels: ui.aggLevels,
        aggCollapsed: ui.aggCollapsed,
        aggExportNames: ui.aggExportNames,
        nominalLevels: ui.nominalLevels,
        nominalCollapsed: ui.nominalCollapsed,
        dailyLevels: ui.dailyLevels,
        dailyCollapsed: ui.dailyCollapsed,
        listYearScope: ui.listYearScope,
        alertsCollapsed: ui.alertsCollapsed,
        monthlyCollapsed: ui.monthlyCollapsed,
        weeklyCollapsed: ui.weeklyCollapsed,
        calArea: ui.calArea,
        showSectorPills: ui.showSectorPills,
        sectors: ui.filters.sectors,
        knownSectors: ui.knownSectors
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

  // Uma enfermaria criada depois de o filtro ter sido guardado entra nele, se estavam todas escolhidas (v2.29.0).
  function adoptNewSectors(visibleIds) {
    var fresh = visibleIds.filter(function (id) { return ui.knownSectors.indexOf(id) < 0; });
    if (!fresh.length) return;
    var hadAll = visibleIds.every(function (id) { return fresh.indexOf(id) >= 0 || ui.filters.sectors.indexOf(id) >= 0; });
    if (ui.calArea === 'ALL' && hadAll) {
      ui.filters.sectors = ui.filters.sectors.concat(fresh.filter(function (id) { return ui.filters.sectors.indexOf(id) < 0; }));
    }
    ui.knownSectors = ui.knownSectors.concat(fresh);
  }

  function getNormalizedSectorsFilter() {
    var visibleIds = getVisibleSectorIds();
    adoptNewSectors(visibleIds);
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

  // Pop-up com a descrição sumária da ausência (ver ui-extras.js).
  function absTip(a) {
    return App.absTipAttr ? App.absTipAttr(a) : '';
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
    if (!App.Flt.isAll(ui.filters.category)) {
      chips.push({ key: 'category', label: 'Categoria: ' + App.Flt.label(ui.filters.category, '', function (id) { return App.getCategoryMeta(id).label; }) });
    }
    if (!App.Flt.isAll(ui.filters.memberId)) {
      var membersList = (App.Store.getState && App.Store.getState().members) || [];
      chips.push({ key: 'member', label: (App.Flt.list(ui.filters.memberId).length > 1 ? 'Pessoas: ' : 'Pessoa: ') + App.Flt.label(ui.filters.memberId, '', function (id) {
        var mFound = membersList.find(function (m) { return m.id === id; });
        return mFound ? App.formatMemberName(mFound) : id;
      }) });
    }
    if (!App.Flt.isAll(ui.filters.reason)) {
      chips.push({ key: 'reason', label: 'Razão: ' + App.Flt.label(ui.filters.reason, '', function (id) { return App.getReasonMeta(id).label; }) });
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
      if (!App.Flt.match(ui.filters.category, member.category)) {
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

  // Recolher/expandir por nível (Sector ou Categoria), isoladamente, além de «todos».
  function renderLevelGroupButtons(prefix, groupRes, groupBy) {
    if (!groupRes || groupRes.topKeys.length === 0) return '';
    var secLevel = groupBy === 'category' ? 'sub' : 'top';
    var catLevel = groupBy === 'category' ? 'top' : 'sub';
    function pair(label, level) {
      return '<span class="group-ctrls">' +
        '<span class="group-ctrls-label">' + label + ':</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-grp-act="' + prefix + '|' + level + '|collapse" title="Recolher todos os grupos de ' + label.toLowerCase() + '">Recolher</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-grp-act="' + prefix + '|' + level + '|expand" title="Expandir todos os grupos de ' + label.toLowerCase() + '">Expandir</button>' +
        '</span>';
    }
    return '<span class="group-ctrls-wrap" data-grp-keys="' + App.escapeHtml(JSON.stringify({ top: groupRes.topKeys, sub: groupRes.subKeys })) + '" data-grp-prefix="' + prefix + '" style="display:inline-flex;gap:10px;flex-wrap:wrap;">' +
      pair('Sectores', secLevel) + pair('Categorias', catLevel) + '</span>';
  }

  function renderBadgesForAbsence(absence, member, iso) {
    var rMeta = App.getReasonMeta(absence.reason);
    var pMeta = App.CONFIG.PERIODS[absence.period] || App.CONFIG.PERIODS.full;
    var sMeta = App.absenceStatus(absence);
    var shortPeriod = pMeta.short ? ' (' + pMeta.short + ')' : '';
    var pendingCls = App.absenceClass(absence, iso);
    var memberDisplay = member ? App.formatMemberName(member) : '';
    var label = memberDisplay + shortPeriod;
    return (
      '<div class="absence-chip' + pendingCls + '" data-absence-id="' + App.escapeHtml(absence.id) + '" ' +
      'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';"' +
      (absTip(absence) || ' title="' + App.escapeHtml((memberDisplay ? memberDisplay + ' · ' : '') + rMeta.label + ' · ' + pMeta.label + ' · ' + sMeta.label) + '"') + '>' +
      '<span style="overflow:hidden;text-overflow:ellipsis;">' + App.escapeHtml(label) + '</span>' +
      (absence.status === 'pendente' ? '<span style="font-size:10px;">⏳</span>' : '') + App.overMark(absence, iso) +
      '</div>'
    );
  }

  function getPeriodLabel() {
    var d = D.parseISO(ui.anchorDate);
    if (ui.subView === 'anual' || (ui.subView === 'mensal_resumo' && ui.monthlyTab === 'anual')) return 'Ano ' + d.getFullYear();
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

    var catOpts = App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '" data-short="' + App.escapeHtml(c.short) + '"' + App.msSel(ui.filters.category, c.id) + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');

    var memberOpts = members.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '" data-short="' + App.escapeHtml(App.formatMemberName(m)) + '"' + App.msSel(ui.filters.memberId, m.id) + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.sector) + ')</option>';
    }).join('');

    var reasonOpts = App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<option value="' + App.escapeHtml(r.id) + '"' + App.msSel(ui.filters.reason, r.id) + '>' + App.escapeHtml(r.label) + '</option>';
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
      '      <select class="input-select" multiple data-ms="Todas as Categorias" id="flt-category" aria-label="Filtrar por categoria">' + catOpts + '</select>' +
      '      <select class="input-select" multiple data-ms="Todas as Pessoas" id="flt-member" aria-label="Filtrar por pessoa">' + memberOpts + '</select>' +
      (reasonsAreHidden() ? '' : '      <select class="input-select" multiple data-ms="Todas as Razões" id="flt-reason" aria-label="Filtrar por razão">' + reasonOpts + '</select>') +
      '      <label class="checkbox-label" data-tooltip="Inclui pedidos pendentes de aprovação nos calendários e no cálculo de presenças."><input type="checkbox" id="flt-pending"' + (ui.filters.includePending ? ' checked' : '') + '> Incluir pendentes</label>' +
      '      <button type="button" class="btn btn-ghost btn-sm" id="flt-reset">Remover filtros</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="legend-bar">' + legend + '<span class="legend-item">· <strong>M</strong>=Manhã · <strong>T</strong>=Tarde · ⏳=Pendente · <strong class="over-mark">⚠</strong>=Excede o saldo de férias · <span class="dot" style="background:var(--danger)"></span>Alerta cobertura</span></div>' +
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
        if (!App.Flt.match(ui.filters.reason, a.reason)) return false;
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
            return '<div class="gantt-chip' + App.absenceClass(ab, null, mStart, mEnd) + '" data-absence-id="' + App.escapeHtml(ab.id) + '" style="background:' + rMeta.color + ';"' + (absTip(ab) || ' title="' + App.escapeHtml(rMeta.label + ': ' + D.formatDatePT(ab.startDate) + ' a ' + D.formatDatePT(ab.endDate)) + '"') + '></div>';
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
        return renderBadgesForAbsence(a, filteredMap[a.memberId], iso);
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
    if (ui.monthlyTab === 'anual') return renderAnnualSummaryView();
    var data = getMonthlySummaryData();
    var today = D.todayISO();
    var numDays = data.days.length;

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

    function renderMemberRow(m) {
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
          var sMeta = App.absenceStatus(ab);
          var badgeTxt = ab.status === 'pendente' ? '⏳' : (pMeta.short || rMeta.label.slice(0, 1).toUpperCase());
          var tipTxt = memberDisplay + ' · ' + D.formatDatePT(iso) + ' · ' + rMeta.label + ' (' + pMeta.label + ') · ' + sMeta.label + (mAbs.length > 1 ? ' (+' + (mAbs.length - 1) + ')' : '');
          return (
            '<td class="' + tdCls.join(' ') + '">' +
            '<span class="mp-absence-pill' + App.absenceClass(ab, iso) + '" ' +
            'data-absence-id="' + App.escapeHtml(ab.id) + '" ' +
            (absTip(ab) ? absTip(ab).trim() + ' ' : 'data-tooltip="' + App.escapeHtml(tipTxt) + '" ') +
            'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';">' +
            App.escapeHtml(badgeTxt) + App.overMark(ab, iso, '!') +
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

    var nomModel = buildNominalModel(data, ui.nominalCollapsed);
    var nomRowsHtml = nomModel.rows.map(function (row) {
      if (row.type === 'member') return renderMemberRow(row.member);
      var isTop = row.depth === 0;
      return (
        '<tr class="' + (isTop ? 'mp-group-row' : 'mp-subgroup-row') + '" data-nom-toggle="' + App.escapeHtml(row.key) + '" role="button" tabindex="0" aria-expanded="' + (!row.collapsed) + '">' +
        '<td class="col-member ' + (isTop ? 'mp-group-cell' : 'mp-subgroup-cell') + '"' + (row.depth > 1 ? ' style="padding-left:' + (10 + row.depth * 16) + 'px;"' : '') + '>' +
        '  <span class="mp-group-chevron">' + (row.collapsed ? '▸' : '▾') + '</span> ' +
        renderGroupBadge(row) +
        '  <span class="mp-group-count">(' + row.count + ')</span>' +
        '</td>' +
        '<td colspan="' + numDays + '" class="' + (isTop ? 'mp-group-fill' : 'mp-subgroup-fill') + '"></td>' +
        '</tr>'
      );
    }).join('');

    var personMatrixSection = (
      '<div class="card">' +
      '  <div class="card-header" style="margin-bottom:10px;">' +
      '    <div>' +
      '      <h3 class="card-title">Matriz Mensal Nominal</h3>' +
      '      <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Clique num quadrado ou arraste ao longo de vários dias numa linha para criar uma ausência. Clique num grupo para enrolar/desenrolar.</div>' +
      '    </div>' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;" class="no-print">' +
      renderClearFiltersButton() +
      '      <button type="button" class="btn btn-secondary btn-sm" id="mp-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="mp-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="mp-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      renderLevelBar('nom', ui.nominalLevels, nomModel.levelKeys, 'Agrupar pessoas por') +
      renderActiveFiltersChipsOnly() +
      '  <div class="summary-matrix-wrap"><table class="month-person-table">' +
      '    <thead><tr><th class="col-member">Pessoa</th>' + headCols + '</tr></thead>' +
      '    <tbody>' + (nomRowsHtml || '<tr><td colspan="' + (numDays + 1) + '" class="empty-state">Sem membros para mostrar. Adicione elementos na aba Equipa ou ajuste os filtros.</td></tr>') + '</tbody>' +
      '  </table></div>' +
      '</div>'
    );

    var tabsHtml = renderMonthlyTabs();

    if (ui.monthlyTab === 'nominal') {
      return '<div class="stack-md">' + tabsHtml + personMatrixSection + '</div>';
    }

    var aggModel = App.Matrix.buildMonthlyAggregated(data, { levels: ui.aggLevels, collapsed: ui.aggCollapsed });
    return (
      '<div class="stack-md">' +
      tabsHtml +
      '<div class="card">' +
      '  <div class="card-header" style="margin-bottom:10px;">' +
      '    <div>' +
      '      <h3 class="card-title">Matriz Mensal Agregada</h3>' +
      '      <span style="font-size:13px;color:var(--text-muted);">Presentes e ausentes por ' + App.escapeHtml(aggModel.levelsLabel) + ' (passe o cursor sobre um número, ou toque nele, para ver os nomes; clique num dia para o detalhe diário)</span>' +
      '      <div style="font-size:11.5px;color:var(--text-light);margin-top:2px;"><strong>⚠ Vermelho:</strong> alerta de cobertura mínima na linha exacta da regra (sector, ou sector e categoria) · <strong>• Âmbar:</strong> alerta num subgrupo desta linha · A média considera apenas os ' + aggModel.workingDays + ' dias úteis do mês.</div>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      renderExportNamesToggle(aggModel) +
      '      <button type="button" class="btn btn-secondary btn-sm" id="summary-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="summary-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="summary-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      renderLevelBar('agg', ui.aggLevels, aggModel.levelKeys, 'Agregar por') +
      renderActiveFiltersChipsOnly() +
      renderAggTable(aggModel) +
      '</div>' +
      '</div>'
    );
  }

  function renderMonthlyTabs() {
    function tab(id, label) {
      return '<button type="button" role="tab" class="inner-tab' + (ui.monthlyTab === id ? ' active' : '') + '" data-month-tab="' + id + '" aria-selected="' + (ui.monthlyTab === id) + '">' + label + '</button>';
    }
    return '<div class="inner-tabs no-print" role="tablist">' +
      tab('nominal', 'Matriz Mensal Nominal') + tab('agregada', 'Matriz Mensal Agregada') + tab('anual', 'Matriz Anual Agregada') +
      '</div>';
  }

  // Modelo da matriz nominal do mês (pessoas agrupadas pela enfermaria principal no período).
  function buildNominalModel(data, collapsed) {
    var first = data.days[0];
    var last = data.days[data.days.length - 1];
    var members = App.Store.filterMembers(getActiveFilterObj(), { start: first, end: last });
    var secCache = {};
    return App.Matrix.buildNominal({
      members: members,
      levels: ui.nominalLevels,
      collapsed: collapsed || {},
      sectorOf: function (m) {
        if (!(m.id in secCache)) secCache[m.id] = App.Store.getMemberMainSector(m, first, last, getActiveFilterObj());
        return secCache[m.id];
      }
    });
  }

  function renderGroupBadge(row) {
    if (row.kind === 'area') {
      return '<span class="team-area-dot" style="background:' + App.escapeHtml(row.color || '#475569') + ';"></span>' + App.escapeHtml(row.label);
    }
    if (row.kind === 'sector') {
      return '<span class="badge" style="background:' + (row.bg || '') + ';color:' + (row.color || '') + ';">' + App.escapeHtml(row.label) + '</span>';
    }
    return '<span class="dot" style="background:' + App.escapeHtml(row.color || '#94a3b8') + ';margin-right:6px;"></span>' + App.escapeHtml(row.label);
  }

  // Barra de escolha dos níveis (1.º › 2.º › 3.º) e botões de recolher/expandir por nível.
  function renderLevelBar(prefix, levels, levelKeys, title) {
    var LL = App.Matrix.LEVEL_LABELS;
    function levelSelect(idx) {
      var cur = levels[idx] || '';
      var opts = (idx === 0 ? [] : [{ v: '', l: '— nenhum —' }]).concat(App.Matrix.LEVEL_KINDS.map(function (k) { return { v: k, l: LL[k] }; }));
      return '<select class="input-select input-select-sm" data-lvl-sel="' + prefix + '|' + idx + '" aria-label="' + (idx + 1) + '.º nível de agrupamento">' +
        opts.map(function (o) { return '<option value="' + o.v + '"' + (cur === o.v ? ' selected' : '') + '>' + o.l + '</option>'; }).join('') + '</select>';
    }
    var act = App.Matrix.activeLevels(levels);
    // Em matrizes agregadas, o último nível não tem subgrupos: não há o que recolher.
    var lastCollapsible = prefix === 'agg' ? act.length - 1 : act.length;
    var levelBtns = act.slice(0, lastCollapsible).map(function (k, idx) {
      return '<span class="group-ctrls"><span class="group-ctrls-label">' + LL[k] + ':</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-lvl-act="' + prefix + '|' + idx + '|collapse" title="Recolher todos os grupos de ' + LL[k] + '">Recolher</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-lvl-act="' + prefix + '|' + idx + '|expand" title="Expandir todos os grupos de ' + LL[k] + '">Expandir</button></span>';
    }).join('');
    var allBtns = lastCollapsible > 0
      ? '<span class="group-ctrls"><span class="group-ctrls-label">Tudo:</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-lvl-act="' + prefix + '|all|collapse">Recolher</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-lvl-act="' + prefix + '|all|expand">Expandir</button></span>'
      : '';
    return (
      '<div class="card-header no-print level-bar" style="margin-bottom:8px;gap:10px;" data-lvl-keys="' + prefix + '" data-keys="' + App.escapeHtml(JSON.stringify(levelKeys || [])) + '">' +
      '  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><strong style="font-size:13px;">' + App.escapeHtml(title) + '</strong> ' +
      levelSelect(0) + '<span>›</span>' + levelSelect(1) + '<span>›</span>' + levelSelect(2) + '</div>' +
      '  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' + levelBtns + allBtns + '</div>' +
      '</div>'
    );
  }

  // Modelos das matrizes mostradas, para os pop-ups com os nomes (atributo data-rich-tip="agg:...").
  var aggTipModels = {};
  if (App.RichTips && App.RichTips.register) {
    App.RichTips.register('agg', function (arg) {
      var parts = String(arg).split('|');
      var model = aggTipModels[parts[0]];
      return model ? App.Matrix.cellTipHtml(model, Number(parts[1]), parts[2]) : '';
    });
  }

  // Tabela HTML de uma matriz agregada (mensal: colunas = dias; anual: colunas = meses).
  function renderAggTable(model) {
    var tipId = model.period === 'year' ? 'y' : 'm';
    aggTipModels[tipId] = model;
    var nCols = model.columns.length;
    var isYear = model.period === 'year';
    var head = model.columns.map(function (col) {
      var cls = [];
      if (col.today) cls.push('today');
      if (col.holiday) cls.push('holiday');
      else if (col.weekend) cls.push('weekend');
      if (col.status === 'future' || col.status === 'current') cls.push('forecast');
      var inner = isYear
        ? '<button type="button" class="summary-day-btn" data-open-agg-month="' + col.iso + '"><span>' + App.escapeHtml(col.label) + '</span>' + (col.sub ? '<small>' + App.escapeHtml(col.sub) + '</small>' : '') + '</button>'
        : '<button type="button" class="summary-day-btn" data-open-day="' + col.iso + '"><span>' + App.escapeHtml(col.label) + '</span>' + (col.holiday ? '<small title="' + App.escapeHtml(col.holiday.name) + '">🇵🇹</small>' : '<small>' + App.escapeHtml(col.sub) + '</small>') + '</button>';
      return '<th class="' + cls.join(' ') + '" title="' + App.escapeHtml(col.title + (isYear ? ' — clique para abrir a Matriz Mensal Agregada' : '')) + '">' + inner + '</th>';
    }).join('');

    function cellHtml(cell, col, rowIdx, colIdx) {
      var cls = [];
      if (col.today) cls.push('today');
      if (col.holiday) cls.push('holiday');
      else if (col.weekend) cls.push('weekend');
      if (col.status === 'future' || col.status === 'current') cls.push('forecast');
      var marker = '';
      if (cell.alert === 'red') { cls.push('alert-cell'); marker = isYear ? '' : ' ⚠'; }
      else if (cell.alert === 'amber') { cls.push('alert-cell-warn'); marker = ' •'; }
      var txt = cell.v === 0 && !cell.alert ? '<span style="color:var(--text-light);">' + App.escapeHtml(cell.text) + '</span>' : App.escapeHtml(cell.text);
      // O pop-up com os nomes inclui também o texto do alerta, quando o há.
      return '<td' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + ' data-rich-tip="agg:' + tipId + '|' + rowIdx + '|' + colIdx + '"' + '>' + txt + marker + '</td>';
    }

    var body = model.rows.map(function (row, rowIdx) {
      if (row.type === 'section') {
        return '<tr class="group-row"><td colspan="' + (nCols + 2) + '"><span class="tip-label" data-tooltip="' + App.escapeHtml(row.tip || '') + '">' + App.escapeHtml(row.label) + '</span></td></tr>';
      }
      var cells = row.cells.map(function (c, i) { return cellHtml(c, model.columns[i], rowIdx, i); }).join('');
      var avgCell = '<td class="num" data-rich-tip="agg:' + tipId + '|' + rowIdx + '|avg"><strong>' + App.escapeHtml(row.avg.text) + '</strong></td>';
      if (row.type === 'total') {
        return '<tr class="total-row"><td class="col-cat">' + App.escapeHtml(row.label) + '</td>' + cells + avgCell + '</tr>';
      }
      var toggle = row.collapsible
        ? '<button type="button" class="agg-toggle" data-agg-toggle="' + App.escapeHtml(row.key) + '" aria-expanded="' + (!row.collapsed) + '" title="' + (row.collapsed ? 'Expandir' : 'Recolher') + '">' + (row.collapsed ? '▸' : '▾') + '</button>'
        : '<span class="agg-toggle-spacer"></span>';
      return '<tr class="agg-node agg-l' + row.depth + '"><td class="col-cat" style="padding-left:' + (6 + row.depth * 16) + 'px;">' + toggle + renderGroupBadge(row) + '</td>' + cells + avgCell + '</tr>';
    }).join('');

    return '<div class="summary-matrix-wrap"><table class="summary-matrix' + (isYear ? ' summary-matrix-year' : '') + '">' +
      '<thead><tr><th class="col-cat">' + App.escapeHtml(model.levelsLabel) + ' / Indicador</th>' + head + '<th>' + App.escapeHtml(model.avgLabel) + '</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function getAnnualSummaryData(year) {
    var days = D.eachDayBetween(year + '-01-01', year + '-12-31');
    var snapshots = days.map(function (iso) {
      return App.Store.getDaySnapshot(iso, {
        includePending: ui.filters.includePending,
        reason: ui.filters.reason,
        filters: getActiveFilterObj()
      });
    });
    return { year: year, days: days, snapshots: snapshots };
  }

  function buildAnnualModel(collapsed) {
    var year = D.parseISO(ui.anchorDate).getFullYear();
    return App.Matrix.buildAnnualAggregated(getAnnualSummaryData(year), { levels: ui.aggLevels, collapsed: collapsed });
  }

  // Opção «Incluir nomes» nas exportações: só aparece a quem o perfil deixa ver nomes.
  function renderExportNamesToggle(model) {
    if (!App.Matrix.hasNamedPeople(model)) return '';
    return '<label class="checkbox-label" style="font-size:12.5px;" data-tooltip="Acrescenta, por baixo de cada linha de Presentes e Ausentes, as pessoas contadas no período e os respetivos dias (CSV, XLSX e PDF).">' +
      '<input type="checkbox" id="agg-export-names"' + (ui.aggExportNames ? ' checked' : '') + '> Incluir nomes nas exportações</label>';
  }

  function exportModel(model) {
    if (ui.aggExportNames && App.Matrix.hasNamedPeople(model)) model.withNames = true;
    return model;
  }

  function renderAnnualSummaryView() {
    var model = buildAnnualModel(ui.aggCollapsed);
    return (
      '<div class="stack-md">' +
      renderMonthlyTabs() +
      '<div class="card">' +
      '  <div class="card-header" style="margin-bottom:10px;">' +
      '    <div>' +
      '      <h3 class="card-title">Matriz Anual Agregada — ' + model.year + '</h3>' +
      '      <span style="font-size:13px;color:var(--text-muted);">Média diária de presentes e ausentes em cada mês, por ' + App.escapeHtml(model.levelsLabel) + ' (passe o cursor sobre um número, ou toque nele, para ver os nomes; clique num mês para abrir a Matriz Mensal Agregada)</span>' +
      '      <div style="font-size:11.5px;color:var(--text-light);margin-top:2px;">Cada mês: média dos seus dias úteis (sem fins-de-semana nem feriados). Média anual: média dos ' + model.workingDays + ' dias úteis do ano. <em>Previsão</em>/<em>em curso</em>: meses futuros, calculados com as ausências já registadas.</div>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      renderExportNamesToggle(model) +
      '      <button type="button" class="btn btn-secondary btn-sm" id="annual-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="annual-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="annual-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      renderLevelBar('agg', ui.aggLevels, model.levelKeys, 'Agregar por') +
      renderActiveFiltersChipsOnly() +
      renderAggTable(model) +
      '</div>' +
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
                '<div class="absence-chip' + App.absenceClass(ab, dayIso) + '" data-absence-id="' + App.escapeHtml(ab.id) + '"' + absTip(ab) + ' ' +
                'style="background:' + rMeta.bg + ';color:' + rMeta.text + ';border-color:' + rMeta.color + ';justify-content:center;">' +
                App.escapeHtml(rMeta.label) + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' ⏳' : '') + App.overMark(ab, dayIso) +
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
      renderLevelGroupButtons('wk', wkRes, ui.weeklyGroupBy) +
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

    // Presentes / Ausentes com agrupamento configurável (Área, Sector, Categoria; até três níveis).
    var dayIso = ui.anchorDate;
    var levels = ui.dailyLevels.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
    if (!levels.length) levels = ['category'];
    var sectorOrder = {};
    App.CONFIG.SECTORS.forEach(function (sx, i) { sectorOrder[sx.id] = i; });
    var catOrder = {};
    App.CONFIG.CATEGORIES.forEach(function (c, i) { catOrder[c.id] = i; });
    var areaOrder = {};
    (App.CONFIG.AREAS || []).forEach(function (a, i) { areaOrder[a.id] = i + 1; });
    areaOrder.DIR = 0;

    function daySectorOf(m) {
      return App.Store.getMemberSectorOn ? App.Store.getMemberSectorOn(m, dayIso) : m.sector;
    }
    function groupOf(kind, item) {
      var sec = item.sector;
      if (kind === 'area') {
        var ak = App.getSectorGroupKey(sec);
        var aMeta = ak === 'DIR' ? { name: 'Direção e Coordenações', color: '#475569' } : App.getAreaMeta(ak);
        return { id: ak, order: areaOrder[ak] !== undefined ? areaOrder[ak] : 99, label: aMeta.name || ak, html: '<span class="team-area-dot" style="background:' + App.escapeHtml(aMeta.color || '#475569') + ';"></span>' + App.escapeHtml(aMeta.name || ak) };
      }
      if (kind === 'sector') {
        var sMeta = App.getSectorMeta(sec);
        return { id: sec, order: sectorOrder[sec] !== undefined ? sectorOrder[sec] : 999, label: 'Sector ' + sec, html: '<span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">Sector ' + App.escapeHtml(sMeta.label || sec) + '</span>' };
      }
      var cMeta = App.getCategoryMeta(item.member.category);
      return { id: item.member.category, order: catOrder[item.member.category] !== undefined ? catOrder[item.member.category] : 99, label: cMeta.label, html: '<span class="dot" style="background:' + cMeta.color + ';margin-right:6px;"></span>' + App.escapeHtml(cMeta.label) };
    }

    var levelKeys = levels.map(function () { return []; });

    function renderTree(items, boxId, depth, path, rowFn, emptyTxt) {
      if (!items.length) return depth === 0 ? '<div style="padding:10px 12px;color:var(--text-light);font-size:12.5px;">' + emptyTxt + '</div>' : '';
      if (depth >= levels.length) {
        return items.slice().sort(function (a, b) {
          return App.formatMemberName(a.member).localeCompare(App.formatMemberName(b.member), 'pt');
        }).map(rowFn).join('');
      }
      var kind = levels[depth];
      var groups = {};
      var gList = [];
      items.forEach(function (it) {
        var g = groupOf(kind, it);
        if (!groups[g.id]) { groups[g.id] = { def: g, items: [] }; gList.push(groups[g.id]); }
        groups[g.id].items.push(it);
      });
      gList.sort(function (a, b) { return a.def.order - b.def.order || String(a.def.label).localeCompare(String(b.def.label), 'pt'); });
      return gList.map(function (g) {
        var key = boxId + ':' + path + '/' + kind + '=' + g.def.id;
        levelKeys[depth].push(key);
        var collapsed = !!ui.dailyCollapsed[key];
        var people = {};
        g.items.forEach(function (it) { people[it.member.id] = true; });
        return '<div class="dgroup dgroup-l' + depth + '">' +
          '<div class="dgroup-head" data-day-toggle="' + App.escapeHtml(key) + '" role="button" tabindex="0" aria-expanded="' + (!collapsed) + '">' +
          '<span class="mp-group-chevron">' + (collapsed ? '▸' : '▾') + '</span> ' + g.def.html +
          '<span class="dgroup-count">' + Object.keys(people).length + '</span></div>' +
          (function () {
            // Mesmo fechado, percorre os subníveis para conhecer as suas chaves (botões por nível).
            var inner = renderTree(g.items, boxId, depth + 1, path + '/' + kind + '=' + g.def.id, rowFn, emptyTxt);
            return collapsed ? '' : '<div class="dgroup-body">' + inner + '</div>';
          })() +
          '</div>';
      }).join('');
    }

    var presentItems = [];
    var absentItems = [];
    App.CONFIG.CATEGORIES.forEach(function (cat) {
      (snap.presentByCategory[cat.id] || []).forEach(function (it) {
        presentItems.push({ member: it.member, absence: it.absence, presentTurno: it.presentTurno, sector: daySectorOf(it.member) });
      });
      (snap.absentByCategory[cat.id] || []).forEach(function (it) {
        absentItems.push({ member: it.member, absences: it.absences, sector: daySectorOf(it.member) });
      });
    });

    function presentRow(item) {
      var m = item.member;
      var sMeta = App.getSectorMeta(item.sector);
      var turnoBadge = item.absence
        ? '<span class="badge"' + absTip(item.absence) + ' style="background:#fef3c7;color:#92400e;">' + App.escapeHtml(item.presentTurno) + '</span>'
        : '<span class="badge" style="background:#dcfce7;color:#166534;">Dia completo</span>';
      var showSec = levels.indexOf('sector') < 0;
      var showCat = levels.indexOf('category') < 0;
      return (
        '<div class="person-row">' +
        '  <div class="person-main">' +
        renderMemberLink(m) +
        '    <div class="person-meta">' +
        (showSec ? '<span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">Sector ' + App.escapeHtml(item.sector) + '</span>' : '') +
        (showCat ? '<span class="badge">' + App.escapeHtml(App.getCategoryMeta(m.category).short) + '</span>' : '') +
        turnoBadge + '</div>' +
        '  </div>' +
        '</div>'
      );
    }
    function absentRow(item) {
      var m = item.member;
      var sMeta = App.getSectorMeta(item.sector);
      var absBadges = item.absences.map(function (ab) {
        var rMeta = App.getReasonMeta(ab.reason);
        var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
        return (
          '<button type="button" class="badge" data-absence-id="' + App.escapeHtml(ab.id) + '"' + absTip(ab) + ' style="border:1px solid ' + rMeta.color + ';background:' + rMeta.bg + ';color:' + rMeta.text + ';cursor:pointer;">' +
          App.escapeHtml(rMeta.label) + ' · ' + App.escapeHtml(pMeta.label) + (ab.status === 'pendente' ? ' (Pendente)' : '') + App.overMark(ab, ui.anchorDate, ' ⚠ Excede o saldo') +
          '</button>'
        );
      }).join(' ');
      var showSec = levels.indexOf('sector') < 0;
      var showCat = levels.indexOf('category') < 0;
      return (
        '<div class="person-row">' +
        '  <div class="person-main">' +
        renderMemberLink(m) +
        '    <div class="person-meta">' +
        (showSec ? '<span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">Sector ' + App.escapeHtml(item.sector) + '</span>' : '') +
        (showCat ? '<span class="badge">' + App.escapeHtml(App.getCategoryMeta(m.category).short) + '</span>' : '') +
        absBadges + '</div>' +
        '  </div>' +
        '</div>'
      );
    }

    var presentBlocks = renderTree(presentItems, 'P', 0, '', presentRow, 'Sem elementos presentes.');
    var absentBlocks = renderTree(absentItems, 'A', 0, '', absentRow, 'Sem ausências neste dia.');

    var LEVEL_LABELS = { area: 'Área', sector: 'Sector', category: 'Categoria' };
    function levelSelect(idx) {
      var cur = ui.dailyLevels[idx] || '';
      var opts = (idx === 0 ? [] : [{ v: '', l: '— nenhum —' }]).concat(['area', 'sector', 'category'].map(function (k) { return { v: k, l: LEVEL_LABELS[k] }; }));
      return '<select class="input-select input-select-sm" data-day-level="' + idx + '" aria-label="Nível ' + (idx + 1) + ' de agrupamento">' +
        opts.map(function (o) { return '<option value="' + o.v + '"' + (cur === o.v ? ' selected' : '') + '>' + o.l + '</option>'; }).join('') + '</select>';
    }
    var levelBtns = levels.map(function (k, idx) {
      return '<span class="group-ctrls"><span class="group-ctrls-label">' + LEVEL_LABELS[k] + ':</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-day-lvl-act="' + idx + '|collapse">Recolher</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-day-lvl-act="' + idx + '|expand">Expandir</button></span>';
    }).join('');
    var dayGroupBar =
      '<div class="card no-print day-group-bar" data-day-level-keys="' + App.escapeHtml(JSON.stringify(levelKeys)) + '">' +
      '  <div class="card-header" style="margin-bottom:0;gap:10px;">' +
      '    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><strong style="font-size:13px;">Agrupar presentes e ausentes por</strong> ' +
      levelSelect(0) + '<span>›</span>' + levelSelect(1) + '<span>›</span>' + levelSelect(2) + '</div>' +
      '    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' + levelBtns +
      '      <span class="group-ctrls"><span class="group-ctrls-label">Tudo:</span>' +
      '        <button type="button" class="btn btn-ghost btn-xs" data-day-lvl-act="all|collapse">Recolher</button>' +
      '        <button type="button" class="btn btn-ghost btn-xs" data-day-lvl-act="all|expand">Expandir</button></span>' +
      '    </div>' +
      '  </div>' +
      '</div>';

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
      App.Views.Escalas.dayCard(ui.anchorDate) +
      dayGroupBar +
      '<div class="grid-2">' +
      '  <div class="card"><div class="card-header"><h3 class="card-title" style="color:var(--success);">Presentes</h3><span class="badge" style="background:var(--success-soft);color:var(--banner-success-text);" data-tooltip="FTE (Full-Time Equivalent): dia completo = 1,0; meio-dia (Manhã/Tarde) = 0,5.">' + D.formatNumberPT(snap.totals.presentFTE) + ' FTE (' + snap.totals.presenceRate + '%)</span></div><div class="day-list-card">' + presentBlocks + '</div></div>' +
      '  <div class="card"><div class="card-header"><h3 class="card-title" style="color:var(--danger);">Ausentes</h3><span class="badge" style="background:var(--danger-soft);color:var(--banner-danger-text);">' + (snap.totals.absentFull + snap.totals.partial) + ' pessoa(s)</span></div><div class="day-list-card">' + absentBlocks + '</div></div>' +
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
      if (!App.Flt.match(ui.filters.reason, a.reason)) return false;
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
      var sMeta = App.absenceStatus(a);
      var canApprove = App.Store.Permissions.canApproveAbsence(a);
      var canEdit = App.Store.Permissions.canEditAbsence(a);

      return (
        '<tr>' +
        '<td>' + D.formatDatePT(a.startDate) + '</td>' +
        '<td>' + D.formatDatePT(a.endDate) + '</td>' +
        '<td>' + renderMemberLink(m) + '</td>' +
        '<td>' + App.escapeHtml(m.sector) + '</td>' +
        '<td>' + App.escapeHtml(m.category) + '</td>' +
        '<td><span class="badge"' + absTip(a) + ' style="background:' + rMeta.bg + ';color:' + rMeta.text + ';">' + App.escapeHtml(rMeta.label) + '</span></td>' +
        '<td>' + App.escapeHtml(pMeta.label) + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(item.calc.workingDays) + '</strong></td>' +
        '<td><span class="badge badge-status-' + App.escapeHtml(a.status) + '">' + App.escapeHtml(sMeta.label) + '</span>' + (App.Store.isOverBalance(a) ? ' <span class="badge badge-over">⚠ Excede o saldo</span>' : '') + '</td>' +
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
    var vacWork = App.Store.getPendingVacationWork();
    var nVac = vacWork.changes.length + vacWork.proposals.length;
    // Avisos das escalas de urgência nos próximos 14 dias (v2.23.0).
    var nDuty = App.Store.Permissions.canViewDuty() ? App.Duty.warnings(D.todayISO(), D.addDaysISO(D.todayISO(), 14)).length : 0;
    var totalCount = nVac + nDuty + alerts.pendingApprovals.length + alerts.upcomingEvaluations.length + alerts.upcomingCoverageAlerts.length;
    if (totalCount === 0) return '';

    var summaryParts = [];
    if (alerts.pendingApprovals.length > 0) summaryParts.push(alerts.pendingApprovals.length + ' pedido(s) pendente(s)');
    if (nVac > 0) summaryParts.push(nVac + ' alteração(ões) ou dias de férias por decidir');
    if (nDuty > 0) summaryParts.push(nDuty + ' aviso(s) nas escalas (14d)');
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
      if (nVac > 0) pills.push('<button type="button" class="alert-pill-btn warn" data-jump-route="aprovacoes">⏳ <strong>' + nVac + '</strong> alteração(ões) ou dias de férias por decidir</button>');
      if (nDuty > 0) pills.push('<button type="button" class="alert-pill-btn danger" data-jump-route="escalas">⚠ <strong>' + nDuty + '</strong> aviso(s) nas escalas de urgência</button>');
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

  // Membro Clássico e Membro Plus não conhecem o motivo das ausências dos colegas (v2.20.0): filtrar por razão
  // daria contagens erradas, pelo que o filtro não lhes é apresentado.
  function reasonsAreHidden() {
    return App.isMemberRole(App.Store.getCurrentUser().role);
  }

  function render() {
    if (reasonsAreHidden()) ui.filters.reason = 'ALL';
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
    if (ui.subView === 'anual' || ui.subView === 'lista' || (ui.subView === 'mensal_resumo' && ui.monthlyTab === 'anual')) {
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

    var prefix = attrName === 'data-mp-toggle' ? 'mp' : 'wk';
    var keysHolder = container.querySelector('[data-grp-prefix="' + prefix + '"]');
    container.querySelectorAll('[data-grp-act]').forEach(function (btn) {
      var parts = (btn.getAttribute('data-grp-act') || '').split('|');
      if (parts[0] !== prefix || !keysHolder) return;
      btn.addEventListener('click', function () {
        var keys = {};
        try { keys = JSON.parse(keysHolder.getAttribute('data-grp-keys') || '{}'); } catch (e) {}
        var collapse = parts[2] === 'collapse';
        if (parts[1] === 'top') {
          (keys.top || []).forEach(function (k) { collapsedMap[k] = collapse; });
        } else {
          // Nível interior: para o ver é preciso que o nível de topo esteja aberto.
          (keys.top || []).forEach(function (k) { collapsedMap[k] = false; });
          (keys.sub || []).forEach(function (k) { collapsedMap[k] = collapse; });
        }
        saveCalendarPrefs();
        rerender();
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

    function readFlt(sel) { return App.MultiSelect ? App.MultiSelect.value(sel) : (sel.value || 'ALL'); }
    if (fltCat) fltCat.addEventListener('change', function () { ui.filters.category = readFlt(fltCat); rerender(); });
    if (fltMem) fltMem.addEventListener('change', function () { ui.filters.memberId = readFlt(fltMem); rerender(); });
    if (fltReason) fltReason.addEventListener('change', function () { ui.filters.reason = readFlt(fltReason); rerender(); });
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

    // Vista Diário: níveis de agrupamento e recolher/expandir.
    container.querySelectorAll('[data-day-level]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var idx = Number(sel.getAttribute('data-day-level'));
        var next = ui.dailyLevels.slice();
        next[idx] = sel.value;
        // Sem repetições: um nível igual a um anterior é retirado.
        for (var i = 0; i < next.length; i++) {
          for (var j = 0; j < i; j++) if (next[i] && next[i] === next[j]) next[i] = '';
        }
        if (!next[0]) next[0] = 'category';
        ui.dailyLevels = next;
        saveCalendarPrefs();
        rerender();
      });
    });
    container.querySelectorAll('[data-day-toggle]').forEach(function (row) {
      function tg() {
        var k = row.getAttribute('data-day-toggle');
        ui.dailyCollapsed[k] = !ui.dailyCollapsed[k];
        if (!ui.dailyCollapsed[k]) delete ui.dailyCollapsed[k];
        saveCalendarPrefs();
        rerender();
      }
      row.addEventListener('click', tg);
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
    });
    var dayKeysEl = container.querySelector('[data-day-level-keys]');
    container.querySelectorAll('[data-day-lvl-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-day-lvl-act').split('|');
        var lk = [];
        try { lk = JSON.parse(dayKeysEl.getAttribute('data-day-level-keys') || '[]'); } catch (e) {}
        var collapse = parts[1] === 'collapse';
        if (parts[0] === 'all') {
          if (collapse) (lk[0] || []).forEach(function (k) { ui.dailyCollapsed[k] = true; });
          else ui.dailyCollapsed = {};
        } else {
          var lvl = Number(parts[0]);
          // Para ver um nível interior, os níveis acima ficam abertos.
          for (var i = 0; i < lvl; i++) (lk[i] || []).forEach(function (k) { delete ui.dailyCollapsed[k]; });
          if (collapse) {
            (lk[lvl] || []).forEach(function (k) { ui.dailyCollapsed[k] = true; });
          } else {
            (lk[lvl] || []).forEach(function (k) { delete ui.dailyCollapsed[k]; });
          }
        }
        saveCalendarPrefs();
        rerender();
      });
    });

    // Matrizes agregadas (mensal e anual) e Matriz Mensal Nominal: níveis e recolher/expandir.
    function lvlState(prefix) {
      return prefix === 'nom'
        ? { get: function () { return ui.nominalLevels; }, set: function (v) { ui.nominalLevels = v; }, col: function () { return ui.nominalCollapsed; }, setCol: function (v) { ui.nominalCollapsed = v; } }
        : { get: function () { return ui.aggLevels; }, set: function (v) { ui.aggLevels = v; }, col: function () { return ui.aggCollapsed; }, setCol: function (v) { ui.aggCollapsed = v; } };
    }
    container.querySelectorAll('[data-lvl-sel]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var parts = sel.getAttribute('data-lvl-sel').split('|');
        var st = lvlState(parts[0]);
        var next = st.get().slice();
        next[Number(parts[1])] = sel.value;
        st.set(App.Matrix.sanitizeLevels(next, st.get()));
        saveCalendarPrefs();
        rerender();
      });
    });
    container.querySelectorAll('[data-lvl-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-lvl-act').split('|');
        var st = lvlState(parts[0]);
        var holder = container.querySelector('[data-lvl-keys="' + parts[0] + '"]');
        var lk = [];
        try { lk = JSON.parse((holder && holder.getAttribute('data-keys')) || '[]'); } catch (e) {}
        var collapse = parts[2] === 'collapse';
        var map = st.col();
        if (parts[1] === 'all') {
          if (collapse) (lk[0] || []).forEach(function (k) { map[k] = true; });
          else st.setCol({});
        } else {
          var lvl = Number(parts[1]);
          // Para ver um nível interior, os níveis acima ficam abertos.
          for (var i = 0; i < lvl; i++) (lk[i] || []).forEach(function (k) { delete map[k]; });
          (lk[lvl] || []).forEach(function (k) { if (collapse) map[k] = true; else delete map[k]; });
        }
        saveCalendarPrefs();
        rerender();
      });
    });
    function bindToggle(attr, prefix) {
      container.querySelectorAll('[' + attr + ']').forEach(function (el) {
        function tg(e) {
          if (e) e.stopPropagation();
          var k = el.getAttribute(attr);
          var map = lvlState(prefix).col();
          if (map[k]) delete map[k]; else map[k] = true;
          saveCalendarPrefs();
          rerender();
        }
        el.addEventListener('click', tg);
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(e); } });
      });
    }
    bindToggle('data-agg-toggle', 'agg');
    bindToggle('data-nom-toggle', 'nom');
    container.querySelectorAll('[data-open-agg-month]').forEach(function (el) {
      el.addEventListener('click', function () {
        ui.anchorDate = el.getAttribute('data-open-agg-month');
        ui.subView = 'mensal_resumo';
        ui.monthlyTab = 'agregada';
        saveCalendarPrefs();
        rerender();
      });
    });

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
        var headers = ['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', 'Razão', 'Período', 'Dias Úteis', 'Estado', 'Excede o Saldo', 'Observações'];
        var rows = data.map(function (it) {
          var pMeta = App.CONFIG.PERIODS[it.absence.period] || App.CONFIG.PERIODS.full;
          var sMeta = App.absenceStatus(it.absence);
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
            App.Store.isOverBalance(it.absence) ? 'Sim' : '',
            it.absence.notes || ''
          ];
        });
        App.Store.exportCSV('ausencias_equipa.csv', headers, rows);
        App.UI.toast('Ficheiro CSV exportado.', 'success');
      });
    }

    // Exportação PDF da vista actual, precedida da caixa de diálogo «Configurar PDF».
    function runCurrentViewPDF(forceTab) {
      var opts = {
        filters: getActiveFilterObj(),
        reason: ui.filters.reason,
        includePending: ui.filters.includePending
      };
      var d = D.parseISO(ui.anchorDate);
      var collapsedChoice = {
        id: 'groups', label: 'Grupos recolhidos no ecrã',
        options: [{ value: 'all', label: 'Mostrar todas as pessoas' }, { value: 'screen', label: 'Como no ecrã' }],
        value: 'all'
      };
      var spec;
      var exec;
      if (ui.subView === 'anual') {
        spec = { key: 'cal-anual', title: 'PDF — Calendário Anual', sections: [
          { id: 'resumo', label: 'Resumo executivo' },
          { id: 'mensal', label: 'Evolução mensal por razão' },
          { id: 'pessoas', label: 'Mapa anual por pessoa', hint: 'Dias úteis ausentes por mês e saldo de férias' },
          { id: 'feriados', label: 'Feriados do ano' }
        ] };
        exec = function () { App.PdfExport.exportAnnualPDF(d.getFullYear(), opts); };
      } else if (ui.subView === 'mensal') {
        spec = { key: 'cal-mensal', title: 'PDF — Calendário Mensal', sections: [
          { id: 'grelha', label: 'Grelha do mês' },
          { id: 'detalhe', label: 'Lista detalhada das ausências do mês' }
        ] };
        exec = function () { App.PdfExport.exportMonthlyPDF(d.getFullYear(), d.getMonth(), opts); };
      } else if (ui.subView === 'mensal_resumo') {
        var tab = forceTab || ui.monthlyTab;
        var screenChoice = Object.assign({}, collapsedChoice, { value: 'screen' });
        if (tab === 'nominal') {
          spec = { key: 'cal-mensal-nominal', title: 'PDF — Matriz Mensal Nominal', sections: [], extras: [screenChoice] };
          exec = function (cfg) {
            cfg.sections = { agregada: false, alertas: false, feriados: false, nominal: true };
            var sData = getMonthlySummaryData();
            opts.nominalModel = buildNominalModel(sData, cfg.extras.groups === 'all' ? {} : ui.nominalCollapsed);
            App.PdfExport.exportMonthlySummaryPDF(sData, opts);
          };
        } else if (tab === 'anual') {
          spec = { key: 'cal-anual-agregada', title: 'PDF — Matriz Anual Agregada', sections: [], extras: [Object.assign({}, screenChoice, { label: 'Grupos recolhidos no ecrã', options: [{ value: 'all', label: 'Mostrar todos os grupos' }, { value: 'screen', label: 'Como no ecrã' }] })] };
          exec = function (cfg) {
            App.PdfExport.exportAnnualAggregatedPDF(exportModel(buildAnnualModel(cfg.extras.groups === 'all' ? {} : ui.aggCollapsed)), opts);
          };
        } else {
          spec = { key: 'cal-mensal-agregada', title: 'PDF — Matriz Mensal Agregada', sections: [
            { id: 'agregada', label: 'Matriz agregada (presentes e ausentes por grupo)' },
            { id: 'alertas', label: 'Alertas de cobertura mínima do mês' },
            { id: 'feriados', label: 'Feriados do mês' }
          ], extras: [Object.assign({}, screenChoice, { options: [{ value: 'all', label: 'Mostrar todos os grupos' }, { value: 'screen', label: 'Como no ecrã' }] })] };
          exec = function (cfg) {
            cfg.sections.nominal = false;
            var sData = getMonthlySummaryData();
            opts.aggModel = exportModel(App.Matrix.buildMonthlyAggregated(sData, { levels: ui.aggLevels, collapsed: cfg.extras.groups === 'all' ? {} : ui.aggCollapsed }));
            App.PdfExport.exportMonthlySummaryPDF(sData, opts);
          };
        }
      } else if (ui.subView === 'semanal') {
        spec = { key: 'cal-semanal', title: 'PDF — Escala Semanal', sections: [
          { id: 'matriz', label: 'Quadro por pessoa' },
          { id: 'resumo', label: 'Resumo diário por categoria (FTE)' }
        ], extras: [collapsedChoice] };
        exec = function (cfg) {
          if (cfg.extras.groups === 'screen') opts.collapsed = ui.weeklyCollapsed;
          App.PdfExport.exportWeeklyPDF(D.startOfWeekISO(ui.anchorDate), ui.weeklyGroupBy, opts);
        };
      } else if (ui.subView === 'diario') {
        spec = { key: 'cal-diario', title: 'PDF — Folha Diária', orientation: 'portrait', sections: [
          { id: 'alertas', label: 'Alertas de cobertura mínima' },
          { id: 'resumo', label: 'Resumo por categoria' },
          { id: 'presentes', label: 'Lista de presentes' },
          { id: 'ausentes', label: 'Lista de ausentes' },
          { id: 'matriz', label: 'Matriz Sector × Categoria' }
        ] };
        exec = function () { App.PdfExport.exportDailyPDF(ui.anchorDate, opts); };
      } else {
        spec = { key: 'cal-lista', title: 'PDF — Lista de Ausências', sections: [
          { id: 'observacoes', label: 'Coluna de observações' }
        ] };
        exec = function () { App.PdfExport.exportListPDF(getFilteredListRecords(), opts); };
      }
      if (App.PdfDialog) {
        App.PdfDialog.run(spec, exec);
        return;
      }
      try {
        exec({ sections: {}, extras: {} });
        App.UI.toast('PDF gerado com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
      }
    }

    var calPdfBtn = container.querySelector('#cal-export-pdf');
    if (calPdfBtn) calPdfBtn.addEventListener('click', function () { runCurrentViewPDF(); });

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
    if (listPdfBtn) listPdfBtn.addEventListener('click', function () { runCurrentViewPDF(); });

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

    function filtersSummaryText() {
      var activeSecSum = getNormalizedSectorsFilter();
      var visibleIdsSum = getVisibleSectorIds();
      return 'Sectores: ' + (visibleIdsSum.length === 1 ? visibleIdsSum[0] : (activeSecSum.length === visibleIdsSum.length ? 'Todos' : activeSecSum.join(', ')));
    }
    function aggModelCsv(model) {
      var headers = [model.levelsLabel + ' / Indicador'].concat(model.columns.map(function (col) {
        return col.kind === 'day' ? D.formatDatePT(col.iso) : col.label + (col.sub ? ' (' + col.sub + ')' : '');
      })).concat([model.avgLabel]);
      var rows = [];
      var namesAt = model.withNames ? App.Matrix.namesRowIndexes(model) : [];
      model.rows.forEach(function (row, i) {
        if (row.type === 'section') { rows.push([row.label.toUpperCase()]); return; }
        var label = row.type === 'node' ? App.Matrix.indentLabel(row) : row.label;
        rows.push([label].concat(row.cells.map(function (c) { return c.text + (c.alert === 'red' ? ' (!)' : ''); })).concat([row.avg.text]));
        if (namesAt.indexOf(i) >= 0) {
          var perMonth = App.Matrix.namesByColumn(model, i);
          if (perMonth.some(function (l) { return l.length; })) {
            rows.push([App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: App.Matrix.namesRowLabel(model, true) })]
              .concat(perMonth.map(function (l) { return l.join('; '); })).concat(['']));
          }
        } else if (namesAt.indexOf(i) >= 0) {
          var txt = App.Matrix.peopleText(model, i);
          if (txt) rows.push([App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: 'Pessoas: ' + txt })]);
        }
      });
      var legend = model.withNames ? App.Matrix.initialsLegend(model) : [];
      if (legend.length) {
        rows.push([]);
        rows.push(['LEGENDA DAS INICIAIS']);
        legend.forEach(function (e) { rows.push([e.initials, e.name]); });
      }
      return { headers: headers, rows: rows };
    }

    var sumExportBtn = container.querySelector('#summary-export-csv');
    if (sumExportBtn) {
      sumExportBtn.addEventListener('click', function () {
        var sData = getMonthlySummaryData();
        var csv = aggModelCsv(exportModel(App.Matrix.buildMonthlyAggregated(sData, { levels: ui.aggLevels, collapsed: ui.aggCollapsed })));
        App.Store.exportCSV('matriz_agregada_' + sData.year + '_' + D.pad2(sData.month + 1) + '.csv', csv.headers, csv.rows);
        App.UI.toast('Matriz mensal agregada exportada para CSV.', 'success');
      });
    }

    var sumXlsxBtn = container.querySelector('#summary-export-xlsx');
    if (sumXlsxBtn) {
      sumXlsxBtn.addEventListener('click', async function () {
        try {
          var sData = getMonthlySummaryData();
          await App.XlsxExport.exportMonthlySummaryXLSX(sData, filtersSummaryText(), {
            aggModel: exportModel(App.Matrix.buildMonthlyAggregated(sData, { levels: ui.aggLevels, collapsed: ui.aggCollapsed })),
            filters: getActiveFilterObj(),
            reason: ui.filters.reason,
            includePending: ui.filters.includePending,
            parts: { aggregated: true, nominal: false }
          });
          App.UI.toast('Matriz agregada exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var sumPdfBtn = container.querySelector('#summary-export-pdf');
    if (sumPdfBtn) sumPdfBtn.addEventListener('click', function () { runCurrentViewPDF('agregada'); });
    var mpPdfBtn = container.querySelector('#mp-export-pdf');
    if (mpPdfBtn) mpPdfBtn.addEventListener('click', function () { runCurrentViewPDF('nominal'); });
    var anPdfBtn = container.querySelector('#annual-export-pdf');
    if (anPdfBtn) anPdfBtn.addEventListener('click', function () { runCurrentViewPDF('anual'); });

    var namesChk = container.querySelector('#agg-export-names');
    if (namesChk) {
      namesChk.addEventListener('change', function () {
        ui.aggExportNames = !!namesChk.checked;
        saveCalendarPrefs();
      });
    }

    var anCsvBtn = container.querySelector('#annual-export-csv');
    if (anCsvBtn) {
      anCsvBtn.addEventListener('click', function () {
        var model = exportModel(buildAnnualModel(ui.aggCollapsed));
        var csv = aggModelCsv(model);
        App.Store.exportCSV('matriz_anual_agregada_' + model.year + '.csv', csv.headers, csv.rows);
        App.UI.toast('Matriz anual agregada exportada para CSV.', 'success');
      });
    }
    var anXlsxBtn = container.querySelector('#annual-export-xlsx');
    if (anXlsxBtn) {
      anXlsxBtn.addEventListener('click', async function () {
        try {
          await App.XlsxExport.exportAnnualAggregatedXLSX(exportModel(buildAnnualModel(ui.aggCollapsed)), filtersSummaryText());
          App.UI.toast('Matriz anual agregada exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    container.querySelectorAll('[data-month-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = btn.getAttribute('data-month-tab');
        ui.monthlyTab = (t === 'agregada' || t === 'anual') ? t : 'nominal';
        saveCalendarPrefs();
        rerender();
      });
    });

    // Matriz Nominal: CSV com os grupos e as pessoas como no ecrã.
    function nominalRows() {
      var sData = getMonthlySummaryData();
      var model = buildNominalModel(sData, ui.nominalCollapsed);
      var absMap = {};
      sData.days.forEach(function (iso) {
        App.Store.getAbsencesOnDay(iso, { includePending: ui.filters.includePending, reason: ui.filters.reason }).forEach(function (ab) {
          (absMap[ab.memberId + '|' + iso] = absMap[ab.memberId + '|' + iso] || []).push(ab);
        });
      });
      var rows = model.rows.map(function (row) {
        if (row.type === 'group') return [App.Matrix.indentLabel(row) + ' (' + row.count + ')'];
        var m = row.member;
        return [App.formatMemberName(m), App.getSectorAreaLabel(row.sector), row.sector, m.category].concat(sData.days.map(function (iso) {
          if (!App.Store.isMemberActiveOnDate(m, iso)) return '—';
          var list = absMap[m.id + '|' + iso] || [];
          return list.map(function (ab) {
            var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
            return ab.reason + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' [pendente]' : '') + App.overMark(ab, iso, ' [excede o saldo]');
          }).join(' + ');
        }));
      });
      return { data: sData, headers: ['Pessoa / Grupo', 'Área', 'Sector', 'Categoria'].concat(sData.days.map(function (iso) { return D.formatDatePT(iso); })), rows: rows };
    }
    var mpCsvBtn = container.querySelector('#mp-export-csv');
    if (mpCsvBtn) {
      mpCsvBtn.addEventListener('click', function () {
        var nr = nominalRows();
        App.Store.exportCSV('matriz_nominal_' + nr.data.year + '_' + D.pad2(nr.data.month + 1) + '.csv', nr.headers, nr.rows);
        App.UI.toast('Matriz nominal exportada para CSV.', 'success');
      });
    }
    var mpXlsxBtn = container.querySelector('#mp-export-xlsx');
    if (mpXlsxBtn) {
      mpXlsxBtn.addEventListener('click', async function () {
        try {
          var sData = getMonthlySummaryData();
          await App.XlsxExport.exportMonthlySummaryXLSX(sData, filtersSummaryText(), {
            nominalModel: buildNominalModel(sData, ui.nominalCollapsed),
            filters: getActiveFilterObj(),
            reason: ui.filters.reason,
            includePending: ui.filters.includePending,
            parts: { aggregated: false, nominal: true }
          });
          App.UI.toast('Matriz nominal exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }
  }

  App.Views = App.Views || {};
  App.Views.Calendars = {
    getActiveFilterObj: getActiveFilterObj,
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
