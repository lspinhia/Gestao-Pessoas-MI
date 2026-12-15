(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var now = D.parseISO(D.todayISO());
  var ui = {
    areaFilter: App.AreaFilter.create('analises'),
    periodMode: 'year', // 'year' | 'quarter' | 'month' | 'custom'
    year: now.getFullYear(),
    quarter: Math.floor(now.getMonth() / 3) + 1,
    month: now.getMonth() + 1,
    customStart: now.getFullYear() + '-01-01',
    customEnd: now.getFullYear() + '-12-31',
    subTab: 'periodo', // 'periodo' | 'sector' | 'categoria' | 'pessoa'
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

  // Análises restritas à área/enfermarias escolhidas nos botões de área.
  function computeFiltered(startIso, endIso, opts) {
    var f = Object.assign({}, opts.filters || {});
    var active = App.AreaFilter.isActive(ui.areaFilter);
    if (active) {
      var ids = App.AreaFilter.allowedSectors(ui.areaFilter).map(function (x) { return x.id; });
      if (f.sector && f.sector !== 'ALL') ids = ids.filter(function (id) { return id === f.sector; });
      delete f.sector;
      f.sectors = ids;
    }
    var data = App.Store.computeAnalytics(startIso, endIso, Object.assign({}, opts, { filters: f }));
    if (active && data && Array.isArray(data.bySector)) {
      data.bySector = data.bySector.filter(function (x) { return App.AreaFilter.allows(ui.areaFilter, x.sector); });
    }
    return data;
  }

  function areaSummaryPrefix() {
    return App.AreaFilter.isActive(ui.areaFilter) ? 'Área: ' + App.AreaFilter.summary(ui.areaFilter) + ' | ' : '';
  }

  function renderToolbar(range) {
    var yearOpts = '';
    for (var y = now.getFullYear() - 2; y <= now.getFullYear() + 2; y++) {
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
    var sectorOpts = visibleSectors.length === 1
      ? '<option value="' + App.escapeHtml(visibleSectors[0].id) + '" selected>' + App.escapeHtml(visibleSectors[0].label) + '</option>'
      : '<option value="ALL">Todos os Sectores</option>' + visibleSectors.filter(function (s) {
          return App.AreaFilter.allows(ui.areaFilter, s.id);
        }).map(function (s) {
          return '<option value="' + App.escapeHtml(s.id) + '"' + (effSec === s.id ? ' selected' : '') + '>' + App.escapeHtml(s.label) + '</option>';
        }).join('');
    var catOpts = '<option value="ALL">Todas as Categorias</option>' + App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '"' + (ui.filters.category === c.id ? ' selected' : '') + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');
    var reasonOpts = '<option value="ALL">Todas as Razões</option>' + App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<option value="' + App.escapeHtml(r.id) + '"' + (ui.filters.reason === r.id ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var tabs = [
      { id: 'periodo', label: 'Por Período' },
      { id: 'sector', label: 'Por Sector' },
      { id: 'categoria', label: 'Por Categoria' },
      { id: 'pessoa', label: 'Por Pessoa & Férias' }
    ];

    var areaHtml = App.AreaFilter.render(ui.areaFilter, 'an');
    return (
      (areaHtml ? '<div class="toolbar-card no-print">' + areaHtml + '</div>' : '') +
      '<div class="toolbar-card no-print">' +
      '  <div class="toolbar-row">' +
      '    <div class="filters-row">' +
      '      <select class="input-select" id="an-period-mode">' +
      '        <option value="year"' + (ui.periodMode === 'year' ? ' selected' : '') + '>Ano Completo</option>' +
      '        <option value="quarter"' + (ui.periodMode === 'quarter' ? ' selected' : '') + '>Trimestre</option>' +
      '        <option value="month"' + (ui.periodMode === 'month' ? ' selected' : '') + '>Mês</option>' +
      '        <option value="custom"' + (ui.periodMode === 'custom' ? ' selected' : '') + '>Personalizado</option>' +
      '      </select>' +
      (ui.periodMode !== 'custom' ? '<select class="input-select" id="an-year">' + yearOpts + '</select>' : '') +
      extraPeriod +
      '      <span style="font-size:12px;color:#64748b;">(' + D.formatDatePT(range.start) + ' a ' + D.formatDatePT(range.end) + ')</span>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="an-export-csv">Exportar CSV</button>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="an-export-xlsx">Exportar XLSX</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="an-export-pdf">Exportar PDF</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="toolbar-row">' +
      '    <div class="segmented">' +
      tabs.map(function (t) {
        return '<button type="button" class="segmented-btn' + (ui.subTab === t.id ? ' active' : '') + '" data-an-tab="' + t.id + '">' + t.label + '</button>';
      }).join('') +
      '    </div>' +
      '    <div class="filters-row">' +
      '      <select class="input-select" id="an-sector">' + sectorOpts + '</select>' +
      '      <select class="input-select" id="an-category">' + catOpts + '</select>' +
      '      <select class="input-select" id="an-reason">' + reasonOpts + '</select>' +
      '      <label class="checkbox-label" data-tooltip="Quando ativo, inclui também pedidos com estado Pendente nas métricas e gráficos."><input type="checkbox" id="an-pending"' + (ui.filters.includePending ? ' checked' : '') + '> Incluir pendentes</label>' +
      '    </div>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderKPIs(data) {
    return (
      '<div class="grid-4">' +
      '  <div class="kpi-card"><div class="kpi-label"><span class="tip-label" data-tooltip="Percentagem média de dias úteis em que os elementos estiveram presentes face à sua capacidade ativa no período.">Taxa Média de Presença</span></div><div class="kpi-value">' + data.avgPresenceRate + '%</div><div class="kpi-sub">' + data.membersCount + ' membros · ' + data.workingDaysCount + ' dias úteis</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label"><span class="tip-label" data-tooltip="Soma dos dias úteis de ausência (excluindo fins-de-semana e feriados). Meios-dias contam como 0,5.">Total Dias de Ausência</span></div><div class="kpi-value">' + D.formatNumberPT(data.totalWorkingAbsences) + ' <span style="font-size:14px;color:#64748b;font-weight:500;">úteis</span></div><div class="kpi-sub">' + D.formatNumberPT(data.totalCalendarAbsences) + ' dias de calendário · ' + data.matchingRecordsCount + ' registos</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label"><span class="tip-label" data-tooltip="Número de dias úteis em que pelo menos um sector ou categoria ficou abaixo da cobertura mínima definida.">Dias com Alerta Cobertura</span></div><div class="kpi-value" style="color:' + (data.alertDaysList.length > 0 ? '#dc2626' : '#16a34a') + ';">' + data.alertDaysList.length + '</div><div class="kpi-sub">' + (data.alertDaysList.length > 0 ? 'Abaixo do mínimo definido' : 'Sem quebras de cobertura') + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label"><span class="tip-label" data-tooltip="Pedidos de ausência que ainda aguardam aprovação no intervalo selecionado.">Pedidos Pendentes no Período</span></div><div class="kpi-value">' + data.pendingCount + '</div><div class="kpi-sub">' + (ui.filters.includePending ? 'Incluídos nas métricas' : 'Excluídos das métricas') + '</div></div>' +
      '</div>'
    );
  }

  function renderReasonHeaders() {
    return App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<th class="num" title="' + App.escapeHtml(r.label) + '">' + App.escapeHtml(r.label.split(' ')[0]) + '</th>';
    }).join('');
  }

  function renderPeriodTab(data) {
    var slices = data.byReason.map(function (r) {
      var meta = App.getReasonMeta(r.reason);
      return { label: meta.label, value: r.workingDays, color: meta.color };
    });

    var alertsHtml = data.alertDaysList.length === 0
      ? '<div class="banner banner-success"><div>Sem dias com alerta de cobertura mínima neste período.</div></div>'
      : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Dia</th><th>Alertas Detetados</th><th class="no-print">Ação</th></tr></thead><tbody>' +
        data.alertDaysList.slice(0, 30).map(function (item) {
          var desc = item.alerts.map(function (al) {
            return al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
          }).join(' · ');
          return '<tr><td><strong>' + D.formatDatePT(item.date) + '</strong></td><td>' + App.escapeHtml(desc) + '</td><td class="no-print"><button type="button" class="btn btn-secondary btn-xs" data-jump-day="' + item.date + '">Abrir Dia</button></td></tr>';
        }).join('') +
        '</tbody></table></div>';

    return (
      '<div class="stack-md">' +
      '  <div class="grid-2">' +
      '    <div class="card"><div class="card-header"><h3 class="card-title">Evolução Mensal por Razão (dias úteis)</h3></div>' + App.Charts.renderStackedBarChart(data.monthlySeries) + '</div>' +
      '    <div class="card"><div class="card-header"><h3 class="card-title">Distribuição por Razão</h3></div>' + App.Charts.renderDonutChart(slices) + '</div>' +
      '  </div>' +
      '  <div class="card"><div class="card-header"><h3 class="card-title"><span class="tip-label" data-tooltip="Dias úteis em que a presença efetiva (FTE) ficou abaixo do mínimo configurado em Definições & Cloud.">Dias Críticos de Cobertura Mínima</span></h3></div>' + alertsHtml + '</div>' +
      '</div>'
    );
  }

  function renderSectorTab(data) {
    var barItems = data.bySector.map(function (s) {
      var meta = App.getSectorMeta(s.sector);
      return {
        label: 'Sector ' + s.sector + ' (' + s.membersCount + ' pessoas)',
        value: s.workingDays,
        color: meta.color,
        extra: 'Presença ' + s.presenceRate + '%'
      };
    });

    var rows = data.bySector.map(function (s) {
      var reasonCols = App.CONFIG.ABSENCE_REASONS.map(function (r) {
        return '<td class="num">' + D.formatNumberPT(s.reasons[r.id] || 0) + '</td>';
      }).join('');
      return (
        '<tr>' +
        '<td><strong>' + App.escapeHtml(s.sector) + '</strong></td>' +
        '<td class="num">' + s.membersCount + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(s.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(s.avgPerPerson) + '</td>' +
        '<td class="num">' + s.presenceRate + '%</td>' +
        '<td class="num">' + (s.alertDays > 0 ? '<span style="color:#dc2626;font-weight:700;">' + s.alertDays + '</span>' : '0') + '</td>' +
        reasonCols +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card"><div class="card-header"><h3 class="card-title">Comparação de Ausências por Sector (dias úteis)</h3></div>' + App.Charts.renderHorizontalBarChart(barItems, 'dias úteis') + '</div>' +
      '  <div class="card"><div class="card-header"><h3 class="card-title">Matriz Detalhada: Sector × Razão</h3></div>' +
      '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Sector</th><th class="num">Membros</th><th class="num">Total Dias</th><th class="num">Média/Pessoa</th><th class="num">Presença</th><th class="num">Alertas</th>' + renderReasonHeaders() + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderCategoryTab(data) {
    var barItems = data.byCategory.map(function (c) {
      var meta = App.getCategoryMeta(c.category);
      return {
        label: c.category + ' (' + c.membersCount + ' pessoas)',
        value: c.workingDays,
        color: meta.color,
        extra: 'Média ' + D.formatNumberPT(c.avgPerPerson) + 'd/pessoa'
      };
    });

    var rows = data.byCategory.map(function (c) {
      var reasonCols = App.CONFIG.ABSENCE_REASONS.map(function (r) {
        return '<td class="num">' + D.formatNumberPT(c.reasons[r.id] || 0) + '</td>';
      }).join('');
      return (
        '<tr>' +
        '<td><strong>' + App.escapeHtml(c.category) + '</strong></td>' +
        '<td class="num">' + c.membersCount + '</td>' +
        '<td class="num"><strong>' + D.formatNumberPT(c.workingDays) + '</strong></td>' +
        '<td class="num">' + D.formatNumberPT(c.avgPerPerson) + '</td>' +
        '<td class="num">' + c.presenceRate + '%</td>' +
        reasonCols +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card"><div class="card-header"><h3 class="card-title">Comparação de Ausências por Categoria (dias úteis)</h3></div>' + App.Charts.renderHorizontalBarChart(barItems, 'dias úteis') + '</div>' +
      '  <div class="card"><div class="card-header"><h3 class="card-title">Matriz Detalhada: Categoria × Razão</h3></div>' +
      '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Categoria</th><th class="num">Membros</th><th class="num">Total Dias</th><th class="num">Média/Pessoa</th><th class="num">Presença</th>' + renderReasonHeaders() + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderPersonTab(data) {
    var rows = data.byPerson.map(function (p) {
      var v = p.vacation;
      var pct = v.quota > 0 ? Math.min(100, Math.round((v.usedDays / v.quota) * 100)) : 0;
      var reasonCols = App.CONFIG.ABSENCE_REASONS.map(function (r) {
        var val = p.reasons[r.id] || 0;
        return '<td class="num">' + (val > 0 ? D.formatNumberPT(val) : '<span style="color:#cbd5e1;">0</span>') + '</td>';
      }).join('');

      return (
        '<tr>' +
        '<td>' + App.renderMemberLink(p.member) + '<br><small style="color:var(--text-light);">' + App.escapeHtml(p.member.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(p.member.category).short) + '</small></td>' +
        '<td class="num"><strong>' + D.formatNumberPT(p.workingDays) + '</strong></td>' +
        '<td class="num">' + p.presenceRate + '%</td>' +
        reasonCols +
        '<td style="min-width:170px;">' +
        '  <div style="display:flex;justify-content:space-between;font-size:11.5px;"><span>Gozadas: <strong>' + D.formatNumberPT(v.usedDays) + '</strong>/' + v.quota + 'd</span><span>Disp.: <strong>' + D.formatNumberPT(v.remainingDays) + 'd</strong></span></div>' +
        '  <div class="progress-track" style="margin-top:4px;"><div class="progress-fill" style="width:' + pct + '%;background:' + (v.remainingDays <= 2 ? 'var(--warning)' : 'var(--accent)') + ';"></div></div>' +
        (v.pendingDays > 0 ? '<small style="color:var(--warning);">+' + D.formatNumberPT(v.pendingDays) + 'd pendentes</small>' : '') +
        '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="card">' +
      '  <div class="card-header"><h3 class="card-title">Análise Individual e Plafond Anual de Férias (' + Number(data.endDate.slice(0, 4)) + ')</h3></div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Pessoa</th><th class="num">Total Úteis</th><th class="num">Presença</th>' + renderReasonHeaders() + '<th>Plafond Férias</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="11" class="empty-state">Sem pessoas para os filtros atuais.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  function render() {
    var range = getDateRange();
    var data = computeFiltered(range.start, range.end, {
      includePending: ui.filters.includePending,
      filters: {
        sector: getEffectiveSectorFilter(),
        category: ui.filters.category,
        reason: ui.filters.reason
      }
    });

    var content = '';
    if (ui.subTab === 'periodo') content = renderPeriodTab(data);
    else if (ui.subTab === 'sector') content = renderSectorTab(data);
    else if (ui.subTab === 'categoria') content = renderCategoryTab(data);
    else content = renderPersonTab(data);

    return '<div class="stack-md">' + renderToolbar(range) + renderKPIs(data) + content + '</div>';
  }

  function bind(container, rerender) {
    App.AreaFilter.bind(container, ui.areaFilter, 'an', function () {
      var effNow = getEffectiveSectorFilter();
      if (effNow !== 'ALL' && !App.AreaFilter.allows(ui.areaFilter, effNow)) ui.filters.sector = 'ALL';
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
    if (sSel) sSel.addEventListener('change', function () { ui.filters.sector = sSel.value; rerender(); });
    if (catSel) catSel.addEventListener('change', function () { ui.filters.category = catSel.value; rerender(); });
    if (rSel) rSel.addEventListener('change', function () { ui.filters.reason = rSel.value; rerender(); });
    if (pChk) pChk.addEventListener('change', function () { ui.filters.includePending = pChk.checked; rerender(); });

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
        var range = getDateRange();
        var data = computeFiltered(range.start, range.end, {
          includePending: ui.filters.includePending,
          filters: { sector: getEffectiveSectorFilter(), category: ui.filters.category, reason: ui.filters.reason }
        });
        var reasonHeaders = App.CONFIG.ABSENCE_REASONS.map(function (r) { return r.label; });
        var headers, rows, filename;
        if (ui.subTab === 'sector') {
          filename = 'analise_por_sector.csv';
          headers = ['Sector', 'Membros', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)', 'Dias Alerta'].concat(reasonHeaders);
          rows = data.bySector.map(function (s) {
            return [s.sector, s.membersCount, D.formatNumberPT(s.workingDays), D.formatNumberPT(s.avgPerPerson), s.presenceRate, s.alertDays]
              .concat(App.CONFIG.ABSENCE_REASONS.map(function (r) { return D.formatNumberPT(s.reasons[r.id] || 0); }));
          });
        } else if (ui.subTab === 'categoria') {
          filename = 'analise_por_categoria.csv';
          headers = ['Categoria', 'Membros', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)'].concat(reasonHeaders);
          rows = data.byCategory.map(function (c) {
            return [c.category, c.membersCount, D.formatNumberPT(c.workingDays), D.formatNumberPT(c.avgPerPerson), c.presenceRate]
              .concat(App.CONFIG.ABSENCE_REASONS.map(function (r) { return D.formatNumberPT(c.reasons[r.id] || 0); }));
          });
        } else {
          filename = 'analise_por_pessoa.csv';
          headers = ['Pessoa', 'Sector', 'Categoria', 'Dias Úteis Ausência', 'Presença (%)', 'Férias Atribuídas', 'Férias Gozadas', 'Férias Disponíveis'].concat(reasonHeaders);
          rows = data.byPerson.map(function (p) {
            return [App.formatMemberName(p.member), p.member.sector, p.member.category, D.formatNumberPT(p.workingDays), p.presenceRate, p.vacation.quota, D.formatNumberPT(p.vacation.usedDays), D.formatNumberPT(p.vacation.remainingDays)]
              .concat(App.CONFIG.ABSENCE_REASONS.map(function (r) { return D.formatNumberPT(p.reasons[r.id] || 0); }));
          });
        }
        App.Store.exportCSV(filename, headers, rows);
        App.UI.toast('Análise exportada para CSV.', 'success');
      });
    }

    var xlsxBtn = container.querySelector('#an-export-xlsx');
    if (xlsxBtn) {
      xlsxBtn.addEventListener('click', async function () {
        try {
          var range = getDateRange();
          var effXlsxSec = getEffectiveSectorFilter();
          var data = computeFiltered(range.start, range.end, {
            includePending: ui.filters.includePending,
            filters: { sector: effXlsxSec, category: ui.filters.category, reason: ui.filters.reason }
          });
          var fTxt = areaSummaryPrefix() + 'Sector: ' + (effXlsxSec === 'ALL' ? 'Todos' : effXlsxSec) + ' | Categoria: ' + (ui.filters.category === 'ALL' ? 'Todas' : ui.filters.category);
          await App.XlsxExport.exportAnalyticsXLSX(data, fTxt);
          App.UI.toast('Análise exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var pdfBtn = container.querySelector('#an-export-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', function () {
        try {
          var range = getDateRange();
          var effPdfSec = getEffectiveSectorFilter();
          var data = computeFiltered(range.start, range.end, {
            includePending: ui.filters.includePending,
            filters: { sector: effPdfSec, category: ui.filters.category, reason: ui.filters.reason }
          });
          var fTxt = areaSummaryPrefix() + 'Sector: ' + (effPdfSec === 'ALL' ? 'Todos' : effPdfSec) + ' | Categoria: ' + (ui.filters.category === 'ALL' ? 'Todas' : ui.filters.category) + ' | ' + (ui.filters.includePending ? 'Inclui pendentes' : 'Apenas aprovadas');
          App.PdfExport.exportAnalyticsPDF(data, fTxt);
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
