(function (global) {
  'use strict';

  // Separador «Análises» (v2.8.0): filtros comuns no topo e sete abas de quadros e gráficos.
  var App = global.App = global.App || {};
  var D = App.Dates;

  var now = D.parseISO(D.todayISO());
  var TABS = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'evolucao', label: 'Evolução' },
    { id: 'areas', label: 'Áreas e Sectores' },
    { id: 'categoria', label: 'Categorias' },
    { id: 'absentismo', label: 'Absentismo e Episódios' },
    { id: 'pessoa', label: 'Pessoas e Férias' },
    { id: 'cobertura', label: 'Cobertura' }
  ];
  var TAB_IDS = TABS.map(function (t) { return t.id; });

  var ui = {
    areaFilter: App.AreaFilter.create('analises'),
    periodMode: 'year', // 'year' | 'quarter' | 'month' | 'custom'
    year: now.getFullYear(),
    quarter: Math.floor(now.getMonth() / 3) + 1,
    month: now.getMonth() + 1,
    customStart: now.getFullYear() + '-01-01',
    customEnd: now.getFullYear() + '-12-31',
    subTab: 'resumo',
    filters: {
      sector: 'ALL',
      category: 'ALL',
      reason: 'ALL',
      includePending: false
    }
  };

  function getDateRange() {
    if (ui.periodMode === 'year') {
      return { start: ui.year + '-01-01', end: ui.year + '-12-31' };
    }
    if (ui.periodMode === 'quarter') {
      var mStart = (ui.quarter - 1) * 3 + 1;
      var mEnd = mStart + 2;
      return {
        start: ui.year + '-' + D.pad2(mStart) + '-01',
        end: ui.year + '-' + D.pad2(mEnd) + '-' + D.pad2(D.daysInMonth(ui.year, mEnd - 1))
      };
    }
    if (ui.periodMode === 'month') {
      return {
        start: ui.year + '-' + D.pad2(ui.month) + '-01',
        end: ui.year + '-' + D.pad2(ui.month) + '-' + D.pad2(D.daysInMonth(ui.year, ui.month - 1))
      };
    }
    return { start: ui.customStart, end: ui.customEnd };
  }

  function getEffectiveSectorFilter() {
    var visible = App.Store.Permissions.getVisibleSectors();
    if (visible.length === 1) return visible[0].id;
    return ui.filters.sector || 'ALL';
  }

  // Análises restritas à área/enfermarias escolhidas nos botões de área e na lista de sectores.
  function computeFiltered(startIso, endIso, opts) {
    var f = Object.assign({}, opts.filters || {});
    var active = App.AreaFilter.isActive(ui.areaFilter);
    if (active) {
      var ids = App.AreaFilter.allowedSectors(ui.areaFilter).map(function (x) { return x.id; });
      if (!App.Flt.isAll(f.sector)) ids = ids.filter(function (id) { return App.Flt.match(f.sector, id); });
      delete f.sector;
      f.sectors = ids;
    }
    var data = App.Store.computeAnalytics(startIso, endIso, Object.assign({}, opts, { filters: f }));
    if (data && Array.isArray(data.bySector)) {
      data.bySector = data.bySector.filter(function (x) {
        return App.AreaFilter.allows(ui.areaFilter, x.sector) && App.Flt.match(f.sectors || f.sector, x.sector);
      });
      var keep = {};
      data.bySector.forEach(function (x) { keep[App.getSectorGroupKey(x.sector)] = true; });
      data.byArea = (data.byArea || []).filter(function (a) { return keep[a.area]; });
    }
    return data;
  }

  function currentData() {
    var range = getDateRange();
    return computeFiltered(range.start, range.end, {
      includePending: ui.filters.includePending,
      filters: {
        sector: getEffectiveSectorFilter(),
        category: ui.filters.category,
        reason: ui.filters.reason
      }
    });
  }

  function filtersSummaryText() {
    var area = App.AreaFilter.isActive(ui.areaFilter) ? 'Área: ' + App.AreaFilter.summary(ui.areaFilter) + ' | ' : '';
    return area +
      'Sector: ' + App.Flt.label(getEffectiveSectorFilter(), 'Todos') +
      ' | Categoria: ' + App.Flt.label(ui.filters.category, 'Todas') +
      ' | Razão: ' + App.Flt.label(ui.filters.reason, 'Todas') +
      ' | ' + (ui.filters.includePending ? 'Inclui pendentes' : 'Apenas aprovadas');
  }

  function pct(v) { return D.formatNumberPT(v) + '%'; }

  function tip(label, text) {
    return '<span class="tip-label" data-tooltip="' + App.escapeHtml(text) + '">' + App.escapeHtml(label) + '</span>';
  }

  function card(title, body, extraHeader) {
    return '<div class="card"><div class="card-header"><h3 class="card-title">' + title + '</h3>' + (extraHeader || '') + '</div>' + body + '</div>';
  }

  function table(headHtml, rowsHtml, emptyCols, emptyTxt) {
    return '<div class="table-wrap"><table class="data-table"><thead><tr>' + headHtml + '</tr></thead><tbody>' +
      (rowsHtml || '<tr><td colspan="' + emptyCols + '" class="empty-state">' + (emptyTxt || 'Sem dados para os filtros actuais.') + '</td></tr>') +
      '</tbody></table></div>';
  }

  function renderToolbar(range) {
    var yearOpts = '';
    for (var y = now.getFullYear() - 3; y <= now.getFullYear() + 2; y++) {
      yearOpts += '<option value="' + y + '"' + (ui.year === y ? ' selected' : '') + '>' + y + '</option>';
    }

    var extraPeriod = '';
    if (ui.periodMode === 'quarter') {
      extraPeriod = '<select class="input-select" id="an-quarter">' +
        [1, 2, 3, 4].map(function (q) {
          return '<option value="' + q + '"' + (ui.quarter === q ? ' selected' : '') + '>' + q + '.º Trimestre</option>';
        }).join('') + '</select>';
    } else if (ui.periodMode === 'month') {
      extraPeriod = '<select class="input-select" id="an-month">' +
        D.MONTH_NAMES.map(function (m, idx) {
          return '<option value="' + (idx + 1) + '"' + (ui.month === idx + 1 ? ' selected' : '') + '>' + m + '</option>';
        }).join('') + '</select>';
    } else if (ui.periodMode === 'custom') {
      extraPeriod = '<input type="date" class="input" id="an-cstart" value="' + App.escapeHtml(ui.customStart) + '"> <span>a</span> <input type="date" class="input" id="an-cend" value="' + App.escapeHtml(ui.customEnd) + '">';
    }

    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var effSec = getEffectiveSectorFilter();
    var sectorSel = visibleSectors.length === 1
      ? '<span class="badge">Sector ' + App.escapeHtml(visibleSectors[0].label) + '</span>'
      : '<select class="input-select" multiple data-ms="Todos os Sectores" id="an-sector" aria-label="Filtrar por sector">' + visibleSectors.filter(function (s) {
          return App.AreaFilter.allows(ui.areaFilter, s.id);
        }).map(function (s) {
          return '<option value="' + App.escapeHtml(s.id) + '"' + App.msSel(effSec, s.id) + '>' + App.escapeHtml(s.label) + '</option>';
        }).join('') + '</select>';
    var catOpts = App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '" data-short="' + App.escapeHtml(c.short) + '"' + App.msSel(ui.filters.category, c.id) + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');
    var reasonOpts = App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<option value="' + App.escapeHtml(r.id) + '"' + App.msSel(ui.filters.reason, r.id) + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var areaHtml = App.AreaFilter.render(ui.areaFilter, 'an');
    return (
      '<div class="toolbar-card no-print">' +
      (areaHtml ? '<div style="margin-bottom:10px;">' + areaHtml + '</div>' : '') +
      '  <div class="toolbar-row">' +
      '    <div class="filters-row">' +
      '      <select class="input-select" id="an-period-mode" aria-label="Período">' +
      '        <option value="year"' + (ui.periodMode === 'year' ? ' selected' : '') + '>Ano Completo</option>' +
      '        <option value="quarter"' + (ui.periodMode === 'quarter' ? ' selected' : '') + '>Trimestre</option>' +
      '        <option value="month"' + (ui.periodMode === 'month' ? ' selected' : '') + '>Mês</option>' +
      '        <option value="custom"' + (ui.periodMode === 'custom' ? ' selected' : '') + '>Personalizado</option>' +
      '      </select>' +
      (ui.periodMode !== 'custom' ? '<select class="input-select" id="an-year" aria-label="Ano">' + yearOpts + '</select>' : '') +
      extraPeriod +
      '      <span style="font-size:12px;color:var(--text-light);">(' + D.formatDatePT(range.start) + ' a ' + D.formatDatePT(range.end) + ')</span>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="an-export-csv" title="Exporta os quadros da aba actual">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="an-export-xlsx" title="Livro com todas as análises (uma folha por tema)">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="an-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="toolbar-row">' +
      '    <div class="filters-row">' +
      sectorSel +
      '      <select class="input-select" multiple data-ms="Todas as Categorias" id="an-category" aria-label="Filtrar por categoria">' + catOpts + '</select>' +
      '      <select class="input-select" multiple data-ms="Todas as Razões" id="an-reason" aria-label="Filtrar por razão">' + reasonOpts + '</select>' +
      '      <label class="checkbox-label" data-tooltip="Quando ativo, inclui também pedidos com estado Pendente nas métricas e gráficos."><input type="checkbox" id="an-pending"' + (ui.filters.includePending ? ' checked' : '') + '> Incluir pendentes</label>' +
      '      <button type="button" class="btn btn-ghost btn-sm" id="an-reset">Remover filtros</button>' +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<div class="inner-tabs no-print" role="tablist">' +
      TABS.map(function (t) {
        return '<button type="button" role="tab" class="inner-tab' + (ui.subTab === t.id ? ' active' : '') + '" data-an-tab="' + t.id + '" aria-selected="' + (ui.subTab === t.id) + '">' + t.label + '</button>';
      }).join('') +
      '</div>'
    );
  }

  function kpi(label, tipText, value, sub, color) {
    return '<div class="kpi-card"><div class="kpi-label">' + tip(label, tipText) + '</div>' +
      '<div class="kpi-value"' + (color ? ' style="color:' + color + ';"' : '') + '>' + value + '</div><div class="kpi-sub">' + sub + '</div></div>';
  }

  function renderKPIs(data) {
    return (
      '<div class="grid-4">' +
      kpi('Taxa Média de Presença', 'Percentagem de dias úteis de presença face à capacidade (dias úteis em que cada pessoa estava colocada).', pct(data.avgPresenceRate), data.membersCount + ' pessoas · ' + data.workingDaysCount + ' dias úteis') +
      kpi('Dias de Ausência', 'Soma dos dias úteis de ausência (sem fins-de-semana e feriados). Meios-dias contam 0,5.', D.formatNumberPT(data.totalWorkingAbsences) + ' <span style="font-size:14px;color:var(--text-light);font-weight:500;">úteis</span>', D.formatNumberPT(data.totalCalendarAbsences) + ' dias de calendário · ' + data.matchingRecordsCount + ' registos') +
      kpi('Absentismo por Doença', 'Dias úteis de Baixa/Atestado a dividir pela capacidade do período (indicador habitual de absentismo).', pct(data.absenteeismRate), D.formatNumberPT(data.sicknessDays) + ' dias úteis de baixa', data.absenteeismRate >= 5 ? 'var(--danger)' : '') +
      kpi('Episódios de Ausência', 'Número de registos de ausência com pelo menos um dia útil no período, e a sua duração média.', String(data.episodesCount), 'Duração média: ' + D.formatNumberPT(data.avgEpisodeDays) + ' dias úteis') +
      '</div>' +
      '<div class="grid-4">' +
      kpi('Dias com Alerta de Cobertura', 'Dias úteis em que pelo menos um sector ou categoria ficou abaixo do mínimo definido nas Regras de Cobertura.', String(data.alertDaysList.length), data.alertDaysList.length ? 'Abaixo do mínimo definido' : 'Sem quebras de cobertura', data.alertDaysList.length ? 'var(--danger)' : 'var(--success)') +
      kpi('Pedidos Pendentes', 'Pedidos de ausência no período que ainda aguardam aprovação.', String(data.pendingCount), ui.filters.includePending ? 'Incluídos nas métricas' : 'Excluídos das métricas') +
      kpi('Média por Pessoa', 'Dias úteis de ausência por pessoa no período.', D.formatNumberPT(data.membersCount ? Math.round((data.totalWorkingAbsences / data.membersCount) * 10) / 10 : 0), 'dias úteis por pessoa') +
      kpi('Capacidade do Período', 'Soma dos dias úteis em que cada pessoa estava colocada nas enfermarias filtradas (base dos cálculos de taxa).', D.formatNumberPT(data.capacityDays), 'pessoa-dias úteis') +
      '</div>'
    );
  }

  function reasonSlices(data) {
    return data.byReason.map(function (r) {
      var meta = App.getReasonMeta(r.reason);
      return { label: meta.label, value: r.workingDays, color: meta.color };
    });
  }

  function renderReasonHeaders() {
    return App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<th class="num" title="' + App.escapeHtml(r.label) + '">' + App.escapeHtml(r.label.split(' ')[0]) + '</th>';
    }).join('');
  }

  function reasonCells(map, faintZero) {
    return App.CONFIG.ABSENCE_REASONS.map(function (r) {
      var v = map[r.id] || 0;
      return '<td class="num">' + (v > 0 || !faintZero ? D.formatNumberPT(v) : '<span style="color:var(--text-light);">0</span>') + '</td>';
    }).join('');
  }

  function monthLabel(mKey, many) {
    var parts = mKey.split('-');
    return D.MONTH_SHORT[Number(parts[1]) - 1] + (many ? '/' + parts[0].slice(2) : '');
  }

  // --- Abas -----------------------------------------------------------------

  function renderResumo(data) {
    var topReason = data.byReason.slice().sort(function (a, b) { return b.workingDays - a.workingDays; })[0];
    var topMeta = topReason && topReason.workingDays > 0 ? App.getReasonMeta(topReason.reason) : null;
    var notes = [];
    if (topMeta) notes.push('O motivo com mais dias úteis de ausência é <strong>' + App.escapeHtml(topMeta.label) + '</strong> (' + D.formatNumberPT(topReason.workingDays) + ' dias, ' + Math.round((topReason.workingDays / Math.max(1, data.totalWorkingAbsences)) * 100) + '% do total).');
    var worstArea = (data.byArea || []).filter(function (a) { return a.capacityDays > 0; }).sort(function (a, b) { return a.presenceRate - b.presenceRate; })[0];
    if (worstArea && (data.byArea || []).length > 1) notes.push('A área com menor taxa de presença é <strong>' + App.escapeHtml(worstArea.name) + '</strong> (' + pct(worstArea.presenceRate) + ').');
    var worstMonth = data.monthlySeries.filter(function (m) { return m.capacityDays > 0; }).sort(function (a, b) { return a.presenceRate - b.presenceRate; })[0];
    if (worstMonth && data.monthlySeries.length > 1) notes.push('O mês com menor presença é <strong>' + App.escapeHtml(D.MONTH_NAMES[Number(worstMonth.month.slice(5, 7)) - 1] + ' ' + worstMonth.month.slice(0, 4)) + '</strong> (' + pct(worstMonth.presenceRate) + ').');
    if (data.alertDaysList.length) notes.push('Houve <strong>' + data.alertDaysList.length + '</strong> dia(s) útil(eis) com alerta de cobertura mínima (ver aba Cobertura).');

    return (
      '<div class="stack-md">' +
      renderKPIs(data) +
      (notes.length ? '<div class="banner banner-info"><div><strong>Em destaque:</strong><ul style="margin:6px 0 0 18px;padding:0;">' + notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div></div>' : '') +
      '<div class="grid-2">' +
      card('Evolução Mensal por Razão (dias úteis)', App.Charts.renderStackedBarChart(data.monthlySeries)) +
      card('Distribuição por Razão', App.Charts.renderDonutChart(reasonSlices(data))) +
      '</div>' +
      '</div>'
    );
  }

  function renderEvolucao(data) {
    var many = data.monthlySeries.length > 12;
    var line = App.Charts.renderLineChart(data.monthlySeries.map(function (m) {
      return { label: monthLabel(m.month, many), value: m.presenceRate };
    }), { unit: '%', max: 100, ref: data.avgPresenceRate, refLabel: 'média ' + pct(data.avgPresenceRate) });
    var wdNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
    var cols = App.Charts.renderColumnChart(data.byWeekday.map(function (v, i) {
      return { label: wdNames[i], value: Math.round(v * 10) / 10, color: 'var(--accent)' };
    }), 'dias úteis');
    var rows = data.monthlySeries.map(function (m) {
      return '<tr><td><strong>' + App.escapeHtml(D.MONTH_NAMES[Number(m.month.slice(5, 7)) - 1] + ' ' + m.month.slice(0, 4)) + '</strong></td>' +
        reasonCells(m.reasons, true) +
        '<td class="num"><strong>' + D.formatNumberPT(m.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(m.capacityDays) + '</td>' +
        '<td class="num">' + pct(m.presenceRate) + '</td></tr>';
    }).join('');
    return (
      '<div class="stack-md">' +
      '<div class="grid-2">' +
      card(tip('Taxa de Presença por Mês', 'Percentagem de dias úteis de presença face à capacidade de cada mês. A linha laranja é a média do período.'), line) +
      card(tip('Ausências por Dia da Semana', 'Dias úteis de ausência que caem em cada dia da semana; ajuda a detectar padrões (por exemplo, segundas ou sextas).'), cols) +
      '</div>' +
      card('Quadro Mensal: Razões, Capacidade e Presença',
        table('<th>Mês</th>' + renderReasonHeaders() + '<th class="num">Total</th><th class="num">' + tip('Capacidade', 'Pessoa-dias úteis disponíveis no mês.') + '</th><th class="num">Presença</th>', rows, 11)) +
      card('Evolução Mensal por Razão (dias úteis)', App.Charts.renderStackedBarChart(data.monthlySeries)) +
      '</div>'
    );
  }

  function renderAreas(data) {
    var areaRows = (data.byArea || []).map(function (a) {
      return '<tr><td><span class="team-area-dot" style="background:' + App.escapeHtml(a.color) + ';"></span><strong>' + App.escapeHtml(a.name) + '</strong></td>' +
        '<td class="num">' + a.membersCount + '</td>' +
        '<td class="num">' + D.formatNumberPT(a.capacityDays) + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(a.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(a.avgPerPerson) + '</td>' +
        '<td class="num">' + pct(a.presenceRate) + '</td>' +
        '<td class="num">' + pct(a.absenteeismRate) + '</td>' +
        '<td class="num">' + (a.alertDays > 0 ? '<span style="color:var(--danger);font-weight:700;">' + a.alertDays + '</span>' : '0') + '</td></tr>';
    }).join('');
    var areaBars = App.Charts.renderHorizontalBarChart((data.byArea || []).map(function (a) {
      return { label: a.name + ' (' + a.membersCount + ' pessoas)', value: a.presenceRate, color: a.color, extra: D.formatNumberPT(a.workingDays) + ' dias de ausência' };
    }), '% presença');

    var barItems = data.bySector.map(function (s) {
      var meta = App.getSectorMeta(s.sector);
      return { label: 'Sector ' + s.sector + ' (' + s.membersCount + ' pessoas)', value: s.workingDays, color: meta.color, extra: 'Presença ' + pct(s.presenceRate) };
    });
    var secRows = data.bySector.map(function (s) {
      return (
        '<tr>' +
        '<td><strong>' + App.escapeHtml(s.sector) + '</strong><br><small style="color:var(--text-light);">' + App.escapeHtml(App.getSectorAreaLabel ? App.getSectorAreaLabel(s.sector) : '') + '</small></td>' +
        '<td class="num">' + s.membersCount + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(s.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(s.avgPerPerson) + '</td>' +
        '<td class="num">' + pct(s.presenceRate) + '</td>' +
        '<td class="num">' + (s.alertDays > 0 ? '<span style="color:var(--danger);font-weight:700;">' + s.alertDays + '</span>' : '0') + '</td>' +
        reasonCells(s.reasons) +
        '</tr>'
      );
    }).join('');
    return (
      '<div class="stack-md">' +
      '<div class="grid-2">' +
      card('Comparação entre Áreas',
        table('<th>Área</th><th class="num">Pessoas</th><th class="num">' + tip('Capacidade', 'Pessoa-dias úteis disponíveis.') + '</th><th class="num">Dias Aus.</th><th class="num">Média/Pessoa</th><th class="num">Presença</th><th class="num">' + tip('Absent. doença', 'Dias de Baixa/Atestado ÷ capacidade.') + '</th><th class="num">' + tip('Dias alerta', 'Dias úteis com pelo menos uma enfermaria da área abaixo do mínimo.') + '</th>', areaRows, 8)) +
      card('Taxa de Presença por Área', areaBars) +
      '</div>' +
      card('Ausências por Sector (dias úteis)', App.Charts.renderHorizontalBarChart(barItems, 'dias úteis')) +
      card('Matriz Detalhada: Sector × Razão',
        table('<th>Sector</th><th class="num">Membros</th><th class="num">Total Dias</th><th class="num">Média/Pessoa</th><th class="num">Presença</th><th class="num">Alertas</th>' + renderReasonHeaders(), secRows, 13)) +
      '</div>'
    );
  }

  function renderCategoria(data) {
    var cats = data.byCategory.filter(function (c) { return c.membersCount > 0 || c.workingDays > 0; });
    var barItems = cats.map(function (c) {
      var meta = App.getCategoryMeta(c.category);
      return { label: c.category + ' (' + c.membersCount + ' pessoas)', value: c.workingDays, color: meta.color, extra: 'Média ' + D.formatNumberPT(c.avgPerPerson) + 'd/pessoa' };
    });
    var presBars = App.Charts.renderHorizontalBarChart(cats.map(function (c) {
      return { label: App.getCategoryMeta(c.category).label, value: c.presenceRate, color: App.getCategoryMeta(c.category).color };
    }), '% presença');
    var rows = cats.map(function (c) {
      return (
        '<tr>' +
        '<td><strong>' + App.escapeHtml(c.category) + '</strong></td>' +
        '<td class="num">' + c.membersCount + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(c.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(c.avgPerPerson) + '</td>' +
        '<td class="num">' + pct(c.presenceRate) + '</td>' +
        reasonCells(c.reasons) +
        '</tr>'
      );
    }).join('');
    return (
      '<div class="stack-md">' +
      '<div class="grid-2">' +
      card('Ausências por Categoria (dias úteis)', App.Charts.renderHorizontalBarChart(barItems, 'dias úteis')) +
      card('Taxa de Presença por Categoria', presBars) +
      '</div>' +
      card('Matriz Detalhada: Categoria × Razão',
        table('<th>Categoria</th><th class="num">Membros</th><th class="num">Total Dias</th><th class="num">Média/Pessoa</th><th class="num">Presença</th>' + renderReasonHeaders(), rows, 12)) +
      '</div>'
    );
  }

  function frequentSickPeople(data) {
    var sick = App.CONFIG.SICKNESS_REASONS || [];
    var byM = {};
    data.episodes.forEach(function (ep) {
      if (ep.isAnonymous || sick.indexOf(ep.reason) < 0) return;
      var x = byM[ep.memberId] || (byM[ep.memberId] = { memberId: ep.memberId, count: 0, days: 0 });
      x.count += 1;
      x.days += ep.workingDays;
    });
    return Object.keys(byM).map(function (k) { return byM[k]; }).filter(function (x) { return x.count >= 3; })
      .sort(function (a, b) { return b.count - a.count || b.days - a.days; });
  }

  function renderAbsentismo(data) {
    var reasonRows = data.byReason.filter(function (r) { return r.count > 0; }).map(function (r) {
      var meta = App.getReasonMeta(r.reason);
      return '<tr><td style="white-space:nowrap;"><span class="dot" style="background:' + meta.color + ';margin-right:6px;"></span>' + App.escapeHtml(meta.label) + '</td>' +
        '<td class="num">' + r.count + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(r.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(r.avgDuration) + '</td>' +
        '<td class="num">' + Math.round((r.workingDays / Math.max(1, data.totalWorkingAbsences)) * 100) + '%</td>' +
        '<td class="num">' + pct(data.capacityDays ? Math.round((r.workingDays / data.capacityDays) * 1000) / 10 : 0) + '</td></tr>';
    }).join('');
    var bandCols = App.Charts.renderColumnChart(data.durationBands.map(function (b) {
      return { label: b.id === '30+' ? '>30' : b.id, value: b.count, color: 'var(--primary)' };
    }), 'episódios');
    var bandRows = data.durationBands.map(function (b) {
      return '<tr><td>' + App.escapeHtml(b.label) + '</td><td class="num">' + b.count + '</td><td class="num">' + D.formatNumberPT(b.workingDays) + '</td>' +
        '<td class="num">' + Math.round((b.count / Math.max(1, data.episodesCount)) * 100) + '%</td></tr>';
    }).join('');
    var freq = frequentSickPeople(data);
    var freqRows = freq.map(function (x) {
      var m = App.Store.getMemberById(x.memberId);
      if (!m) return '';
      return '<tr><td>' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(m.category).short) + '</small></td>' +
        '<td class="num"><strong>' + x.count + '</strong></td><td class="num">' + D.formatNumberPT(x.days) + '</td></tr>';
    }).join('');
    return (
      '<div class="stack-md">' +
      '<div class="grid-4">' +
      kpi('Absentismo por Doença', 'Dias úteis de Baixa/Atestado ÷ capacidade do período.', pct(data.absenteeismRate), D.formatNumberPT(data.sicknessDays) + ' dias úteis de baixa', data.absenteeismRate >= 5 ? 'var(--danger)' : '') +
      kpi('Episódios', 'Registos de ausência com pelo menos um dia útil no período.', String(data.episodesCount), data.matchingRecordsCount + ' registos no total') +
      kpi('Duração Média', 'Dias úteis por episódio.', D.formatNumberPT(data.avgEpisodeDays), 'dias úteis por episódio') +
      kpi('Episódios Curtos', 'Episódios de 1 dia ou menos; muitos episódios curtos podem justificar atenção.', String(data.durationBands[0].count), Math.round((data.durationBands[0].count / Math.max(1, data.episodesCount)) * 100) + '% dos episódios') +
      '</div>' +
      '<div class="grid-2">' +
      card('Episódios por Duração', bandCols + table('<th>Duração</th><th class="num">Episódios</th><th class="num">Dias úteis</th><th class="num">% episódios</th>', bandRows, 4)) +
      card('Episódios e Duração por Razão',
        table('<th>Razão</th><th class="num">Episódios</th><th class="num">Dias úteis</th><th class="num">' + tip('Duração média', 'Dias úteis por episódio.') + '</th><th class="num">% dias</th><th class="num">' + tip('% capacidade', 'Dias úteis da razão ÷ capacidade do período.') + '</th>', reasonRows, 6)) +
      '</div>' +
      card(tip('Pessoas com 3 ou mais episódios de baixa no período', 'Lista de apoio à gestão (por exemplo, para uma conversa de acompanhamento). Só inclui pessoas cujos registos pode consultar.'),
        table('<th>Pessoa</th><th class="num">Episódios</th><th class="num">Dias úteis</th>', freqRows, 3, 'Nenhuma pessoa com 3 ou mais episódios de baixa no período.')) +
      '</div>'
    );
  }

  function renderPessoa(data) {
    var rows = data.byPerson.map(function (p) {
      var v = p.vacation;
      var pctV = v.quota > 0 ? Math.min(100, Math.round((v.usedDays / v.quota) * 100)) : 0;
      return (
        '<tr>' +
        '<td>' + App.renderMemberLink(p.member) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(p.member.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(p.member.category).short) + '</small></td>' +
        '<td class="num"><strong>' + D.formatNumberPT(p.workingDays) + '</strong></td>' +
        '<td class="num">' + pct(p.presenceRate) + '</td>' +
        reasonCells(p.reasons, true) +
        '<td style="min-width:170px;">' +
        '  <div style="display:flex;justify-content:space-between;font-size:11.5px;"><span>Gozadas: <strong>' + D.formatNumberPT(v.usedDays) + '</strong>/' + D.formatNumberPT(v.quota) + 'd</span><span>Disp.: <strong>' + D.formatNumberPT(v.remainingDays) + 'd</strong></span></div>' +
        '  <div class="progress-track" style="margin-top:4px;"><div class="progress-fill" style="width:' + pctV + '%;background:' + (v.remainingDays <= 2 ? 'var(--warning)' : 'var(--accent)') + ';"></div></div>' +
        (v.pendingDays > 0 ? '<small style="color:var(--warning);">+' + D.formatNumberPT(v.pendingDays) + 'd pendentes</small>' : '') + (v.excessDays > 0 ? ' ' + App.Vacations.overBadge(v) : '') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    // Distribuição do gozo de férias (percentagem do plafond já gozada).
    var bands = [
      { label: 'Menos de 25%', min: -1, max: 25, color: '#94a3b8' },
      { label: '25% a 50%', min: 25, max: 50, color: '#38bdf8' },
      { label: '50% a 75%', min: 50, max: 75, color: '#0284c7' },
      { label: '75% a 99%', min: 75, max: 99.999, color: '#0f766e' },
      { label: 'Plafond esgotado', min: 99.999, max: Infinity, color: '#d97706' }
    ].map(function (b) { return Object.assign(b, { value: 0 }); });
    data.byPerson.forEach(function (p) {
      if (!p.vacation.quota) return;
      var used = (p.vacation.usedDays / p.vacation.quota) * 100;
      var b = bands.find(function (x) { return used > x.min && used <= x.max; });
      if (b) b.value += 1;
    });
    var totalQuota = 0;
    var totalUsed = 0;
    data.byPerson.forEach(function (p) { totalQuota += p.vacation.quota || 0; totalUsed += p.vacation.usedDays || 0; });

    return (
      '<div class="stack-md">' +
      '<div class="grid-2">' +
      card(tip('Gozo do Plafond de Férias (' + Number(data.endDate.slice(0, 4)) + ')', 'Número de pessoas por percentagem do plafond anual de férias já gozada.'),
        App.Charts.renderHorizontalBarChart(bands.map(function (b) { return { label: b.label, value: b.value, color: b.color }; }), 'pessoas')) +
      card('Férias no Conjunto',
        '<div class="grid-2">' +
        kpi('Plafond Total', 'Soma dos plafonds anuais das pessoas filtradas.', D.formatNumberPT(totalQuota), 'dias') +
        kpi('Já Gozado', 'Dias de férias aprovados no ano.', D.formatNumberPT(totalUsed), (totalQuota ? Math.round((totalUsed / totalQuota) * 100) : 0) + '% do plafond') +
        '</div>') +
      '</div>' +
      card('Análise Individual e Plafond Anual de Férias (' + Number(data.endDate.slice(0, 4)) + ')',
        table('<th>Pessoa</th><th class="num">Total Úteis</th><th class="num">Presença</th>' + renderReasonHeaders() + '<th>Plafond Férias</th>', rows, 11, 'Sem pessoas para os filtros atuais.')) +
      '</div>'
    );
  }

  function renderCobertura(data) {
    var bySec = {};
    var byWd = [0, 0, 0, 0, 0];
    data.alertDaysList.forEach(function (item) {
      var seen = {};
      item.alerts.forEach(function (al) { seen[al.sector] = true; });
      Object.keys(seen).forEach(function (sx) { bySec[sx] = (bySec[sx] || 0) + 1; });
      var wd = D.weekdayMon0(item.date);
      if (wd < 5) byWd[wd] += 1;
    });
    var secItems = Object.keys(bySec).sort(function (a, b) { return bySec[b] - bySec[a]; }).map(function (sx) {
      return { label: 'Sector ' + sx, value: bySec[sx], color: App.getSectorMeta(sx).color || 'var(--danger)' };
    });
    var alertsHtml = data.alertDaysList.length === 0
      ? '<div class="banner banner-success"><div>Sem dias com alerta de cobertura mínima neste período.</div></div>'
      : table('<th>Dia</th><th>Alertas Detetados</th><th class="no-print">Ação</th>',
        data.alertDaysList.map(function (item) {
          var desc = item.alerts.map(function (al) {
            return al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
          }).join(' · ');
          return '<tr><td><strong>' + D.formatDatePT(item.date) + '</strong></td><td>' + App.escapeHtml(desc) + '</td><td class="no-print"><button type="button" class="btn btn-secondary btn-xs" data-jump-day="' + item.date + '">Abrir Dia</button></td></tr>';
        }).join(''), 3);
    var wdNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
    return (
      '<div class="stack-md">' +
      (data.alertDaysList.length ? '<div class="grid-2">' +
        card('Dias com Alerta por Sector', App.Charts.renderHorizontalBarChart(secItems, 'dias')) +
        card('Dias com Alerta por Dia da Semana', App.Charts.renderColumnChart(byWd.map(function (v, i) { return { label: wdNames[i], value: v, color: 'var(--danger)' }; }), 'dias')) +
        '</div>' : '') +
      card(tip('Dias Críticos de Cobertura Mínima', 'Dias úteis em que a presença efetiva (FTE) ficou abaixo do mínimo configurado nas Regras de Cobertura.'), alertsHtml) +
      '</div>'
    );
  }

  function render() {
    if (TAB_IDS.indexOf(ui.subTab) < 0) ui.subTab = 'resumo';
    var range = getDateRange();
    var data = currentData();
    var content;
    if (ui.subTab === 'evolucao') content = renderEvolucao(data);
    else if (ui.subTab === 'areas') content = renderAreas(data);
    else if (ui.subTab === 'categoria') content = renderCategoria(data);
    else if (ui.subTab === 'absentismo') content = renderAbsentismo(data);
    else if (ui.subTab === 'pessoa') content = renderPessoa(data);
    else if (ui.subTab === 'cobertura') content = renderCobertura(data);
    else content = renderResumo(data);
    return '<div class="stack-md">' + renderToolbar(range) + content + '</div>';
  }

  // --- Exportações ----------------------------------------------------------

  function csvForTab(data) {
    var reasons = App.CONFIG.ABSENCE_REASONS;
    var reasonHeaders = reasons.map(function (r) { return r.label; });
    function rv(map) { return reasons.map(function (r) { return D.formatNumberPT(map[r.id] || 0); }); }
    var t = ui.subTab;
    if (t === 'evolucao') {
      return { name: 'analise_evolucao_mensal.csv', headers: ['Mês'].concat(reasonHeaders).concat(['Total', 'Capacidade', 'Presença (%)']),
        rows: data.monthlySeries.map(function (m) { return [m.month].concat(rv(m.reasons)).concat([D.formatNumberPT(m.workingDays), m.capacityDays, D.formatNumberPT(m.presenceRate)]); }) };
    }
    if (t === 'areas') {
      return { name: 'analise_por_area_e_sector.csv', headers: ['Tipo', 'Área / Sector', 'Membros', 'Capacidade', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)', 'Dias Alerta'].concat(reasonHeaders),
        rows: data.byArea.map(function (a) { return ['Área', a.name, a.membersCount, a.capacityDays, D.formatNumberPT(a.workingDays), D.formatNumberPT(a.avgPerPerson), D.formatNumberPT(a.presenceRate), a.alertDays].concat(rv(a.reasons)); })
          .concat(data.bySector.map(function (s) { return ['Sector', s.sector, s.membersCount, s.capacityDays, D.formatNumberPT(s.workingDays), D.formatNumberPT(s.avgPerPerson), D.formatNumberPT(s.presenceRate), s.alertDays].concat(rv(s.reasons)); })) };
    }
    if (t === 'categoria') {
      return { name: 'analise_por_categoria.csv', headers: ['Categoria', 'Membros', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)'].concat(reasonHeaders),
        rows: data.byCategory.map(function (c) { return [c.category, c.membersCount, D.formatNumberPT(c.workingDays), D.formatNumberPT(c.avgPerPerson), D.formatNumberPT(c.presenceRate)].concat(rv(c.reasons)); }) };
    }
    if (t === 'absentismo') {
      return { name: 'analise_absentismo_episodios.csv', headers: ['Razão', 'Episódios', 'Dias Úteis', 'Duração Média'],
        rows: data.byReason.map(function (r) { return [r.reason, r.count, D.formatNumberPT(r.workingDays), D.formatNumberPT(r.avgDuration)]; })
          .concat([['', '', '', '']]).concat(data.durationBands.map(function (b) { return ['Duração: ' + b.label, b.count, D.formatNumberPT(b.workingDays), '']; })) };
    }
    if (t === 'cobertura') {
      var rows = [];
      data.alertDaysList.forEach(function (item) {
        item.alerts.forEach(function (al) { rows.push([D.formatDatePT(item.date), al.sector, al.category === 'TOTAL' ? 'Total' : al.category, D.formatNumberPT(al.actualPresent), al.minPresent]); });
      });
      return { name: 'analise_cobertura.csv', headers: ['Dia', 'Sector', 'Categoria / Regra', 'Presentes (FTE)', 'Mínimo'], rows: rows };
    }
    if (t === 'resumo') {
      return { name: 'analise_resumo.csv', headers: ['Indicador', 'Valor'], rows: [
        ['Taxa média de presença (%)', D.formatNumberPT(data.avgPresenceRate)],
        ['Dias úteis de ausência', D.formatNumberPT(data.totalWorkingAbsences)],
        ['Dias de calendário de ausência', D.formatNumberPT(data.totalCalendarAbsences)],
        ['Absentismo por doença (%)', D.formatNumberPT(data.absenteeismRate)],
        ['Episódios', data.episodesCount],
        ['Duração média (dias úteis)', D.formatNumberPT(data.avgEpisodeDays)],
        ['Dias com alerta de cobertura', data.alertDaysList.length],
        ['Pedidos pendentes', data.pendingCount],
        ['Pessoas', data.membersCount],
        ['Capacidade (pessoa-dias úteis)', data.capacityDays]
      ].concat(data.byReason.map(function (r) { return ['Dias úteis — ' + r.reason, D.formatNumberPT(r.workingDays)]; })) };
    }
    return { name: 'analise_por_pessoa.csv', headers: ['Pessoa', 'Sector', 'Categoria', 'Dias Úteis Ausência', 'Presença (%)', 'Férias Atribuídas', 'Férias Gozadas', 'Férias Disponíveis'].concat(reasonHeaders),
      rows: data.byPerson.map(function (p) {
        return [App.formatMemberName(p.member), p.member.sector, p.member.category, D.formatNumberPT(p.workingDays), D.formatNumberPT(p.presenceRate), p.vacation.quota, D.formatNumberPT(p.vacation.usedDays), D.formatNumberPT(p.vacation.remainingDays)].concat(rv(p.reasons));
      }) };
  }

  function bind(container, rerender) {
    App.AreaFilter.bind(container, ui.areaFilter, 'an', function () {
      if (!App.Flt.isAll(ui.filters.sector)) {
        var keep = App.Flt.list(ui.filters.sector).filter(function (id) { return App.AreaFilter.allows(ui.areaFilter, id); });
        ui.filters.sector = App.Flt.fromList(keep);
      }
      rerender();
    });
    var modeSel = container.querySelector('#an-period-mode');
    var yearSel = container.querySelector('#an-year');
    var qSel = container.querySelector('#an-quarter');
    var mSel = container.querySelector('#an-month');
    var cStart = container.querySelector('#an-cstart');
    var cEnd = container.querySelector('#an-cend');

    if (modeSel) modeSel.addEventListener('change', function () { ui.periodMode = modeSel.value; rerender(); });
    if (yearSel) yearSel.addEventListener('change', function () { ui.year = Number(yearSel.value); rerender(); });
    if (qSel) qSel.addEventListener('change', function () { ui.quarter = Number(qSel.value); rerender(); });
    if (mSel) mSel.addEventListener('change', function () { ui.month = Number(mSel.value); rerender(); });
    if (cStart) cStart.addEventListener('change', function () { if (cStart.value) { ui.customStart = cStart.value; rerender(); } });
    if (cEnd) cEnd.addEventListener('change', function () { if (cEnd.value) { ui.customEnd = cEnd.value; rerender(); } });

    var sSel = container.querySelector('#an-sector');
    var catSel = container.querySelector('#an-category');
    var rSel = container.querySelector('#an-reason');
    var pChk = container.querySelector('#an-pending');
    if (sSel) sSel.addEventListener('change', function () { ui.filters.sector = App.readFilter(sSel); rerender(); });
    if (catSel) catSel.addEventListener('change', function () { ui.filters.category = App.readFilter(catSel); rerender(); });
    if (rSel) rSel.addEventListener('change', function () { ui.filters.reason = App.readFilter(rSel); rerender(); });
    if (pChk) pChk.addEventListener('change', function () { ui.filters.includePending = pChk.checked; rerender(); });
    var resetBtn = container.querySelector('#an-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        ui.filters.sector = 'ALL';
        ui.filters.category = 'ALL';
        ui.filters.reason = 'ALL';
        App.AreaFilter.reset(ui.areaFilter);
        rerender();
      });
    }

    container.querySelectorAll('[data-an-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.subTab = btn.getAttribute('data-an-tab');
        rerender();
      });
    });

    container.querySelectorAll('[data-jump-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Views.Calendars.openDay(btn.getAttribute('data-jump-day'));
        App.Router.navigate('calendarios');
      });
    });

    var exportBtn = container.querySelector('#an-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        var out = csvForTab(currentData());
        App.Store.exportCSV(out.name, out.headers, out.rows);
        App.UI.toast('Análise exportada para CSV.', 'success');
      });
    }

    var xlsxBtn = container.querySelector('#an-export-xlsx');
    if (xlsxBtn) {
      xlsxBtn.addEventListener('click', async function () {
        try {
          await App.XlsxExport.exportAnalyticsXLSX(currentData(), filtersSummaryText());
          App.UI.toast('Análise exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var pdfBtn = container.querySelector('#an-export-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', function () {
        var spec = { key: 'analises', title: 'PDF — Análises', sections: [
          { id: 'indicadores', label: 'Indicadores gerais' },
          { id: 'evolucao', label: 'Evolução mensal (razões, capacidade e presença)' },
          { id: 'areas', label: 'Comparação entre áreas' },
          { id: 'sector', label: 'Análise por sector' },
          { id: 'categoria', label: 'Análise por categoria' },
          { id: 'absentismo', label: 'Absentismo e episódios' },
          { id: 'pessoas', label: 'Análise individual e férias', hint: 'Lista nominal: confirme antes de partilhar' },
          { id: 'cobertura', label: 'Dias críticos de cobertura' }
        ] };
        var exec = function () { App.PdfExport.exportAnalyticsPDF(currentData(), filtersSummaryText()); };
        if (App.PdfDialog) {
          App.PdfDialog.run(spec, exec);
          return;
        }
        try {
          exec();
          App.UI.toast('PDF de análises gerado com sucesso.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
        }
      });
    }
  }

  App.Views = App.Views || {};
  App.Views.Analytics = {
    render: render,
    bind: bind
  };
})(window);
