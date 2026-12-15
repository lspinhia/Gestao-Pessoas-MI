(function (global) {
  'use strict';

  // Vista «Serviço»: quem está ausente em cada área do Serviço de Medicina Interna.
  // Disponível para Administradores e Coordenadores de Área. Usa a função get_service_overview
  // (apenas nome, categoria, enfermaria e ausências aprovadas; motivos de saúde surgem como «Ausência»).
  var App = global.App = global.App || {};
  var D = App.Dates;

  var ui = { start: null, end: null, covByWard: false };
  var MAX_COVERAGE_DAYS = 31;
  var lastData = null;
  var loading = false;
  var loadError = '';

  function ensureRange() {
    if (ui.start && ui.end) return;
    var today = D.todayISO();
    ui.start = today;
    ui.end = D.addDaysISO(today, 6);
  }

  function sectorOn(assignments, member, iso) {
    var list = assignments.filter(function (a) { return a.memberId === member.id; });
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.startDate <= iso && (!a.endDate || a.endDate >= iso)) return a.sectorId;
    }
    return member.sector;
  }

  function buildSummary(data) {
    var today = ui.start;
    var membersById = {};
    data.members.forEach(function (m) { membersById[m.id] = m; });
    // Primeiro cartão: Direção e Coordenações (grupo 'DIR'); depois as quatro áreas.
    var dirMeta = { id: 'DIR', name: 'Direção e Coordenações', color: '#475569', badge: 'icons/icon-192.png', isGroup: true };
    var areas = [dirMeta].concat(App.CONFIG.AREAS || []).map(function (a) {
      return { meta: a, total: 0, absentToday: 0, rows: [] };
    });
    var byArea = {};
    areas.forEach(function (x) { byArea[x.meta.id] = x; });

    data.members.forEach(function (m) {
      var area = App.getSectorGroupKey(sectorOn(data.assignments, m, today));
      if (byArea[area]) byArea[area].total += 1;
    });

    var countedToday = {};
    data.absences.forEach(function (a) {
      var m = membersById[a.memberId];
      if (!m) return;
      var refDay = a.startDate > ui.start ? a.startDate : ui.start;
      var sector = sectorOn(data.assignments, m, refDay);
      var area = App.getSectorGroupKey(sector);
      if (!byArea[area]) return;
      byArea[area].rows.push({ member: m, sector: sector, absence: a });
      if (a.startDate <= today && a.endDate >= today && !countedToday[m.id]) {
        countedToday[m.id] = true;
        byArea[area].absentToday += 1;
      }
    });
    areas.forEach(function (x) {
      x.rows.sort(function (p, q) {
        return p.absence.startDate < q.absence.startDate ? -1 : p.absence.startDate > q.absence.startDate ? 1 :
          App.formatMemberName(p.member).localeCompare(App.formatMemberName(q.member), 'pt');
      });
    });
    return areas;
  }

  // Painel de cobertura: presentes (em equivalentes a tempo inteiro) por área e enfermaria em cada dia útil.
  // Não conta alunos; meio dia de ausência conta 0,5. Assinala a vermelho as enfermarias abaixo do mínimo
  // definido em «Regras de Cobertura» (categoria Total) e as áreas com alguma enfermaria nessa situação.
  function buildCoverage(data) {
    var customHolidays = (App.Store.getState().settings || {}).customHolidays || [];
    var days = D.eachDayBetween(ui.start, ui.end).filter(function (iso) { return D.isWorkingDay(iso, customHolidays); });
    var truncated = days.length > MAX_COVERAGE_DAYS;
    if (truncated) days = days.slice(0, MAX_COVERAGE_DAYS);
    var minBySector = {};
    (data.rules || []).forEach(function (r) { minBySector[r.sector] = Number(r.minPresent) || 0; });
    var absByMember = {};
    data.absences.forEach(function (a) { (absByMember[a.memberId] = absByMember[a.memberId] || []).push(a); });
    var wards = (App.CONFIG.SECTORS || []).filter(function (s) { return s.areaId && !s.isCoordination; });
    var cells = {};
    wards.forEach(function (w) { cells[w.id] = days.map(function () { return { present: 0, total: 0 }; }); });
    data.members.forEach(function (m) {
      if (App.isStudentCategory(m.category)) return;
      days.forEach(function (iso, idx) {
        if (m.stayStartDate && m.stayStartDate > iso) return;
        if (m.stayEndDate && m.stayEndDate < iso) return;
        var sec = sectorOn(data.assignments, m, iso);
        if (!cells[sec]) return;
        var full = false;
        var half = 0;
        (absByMember[m.id] || []).forEach(function (a) {
          if (a.startDate > iso || a.endDate < iso) return;
          if (!a.period || a.period === 'full') full = true; else half += 0.5;
        });
        var absent = full ? 1 : Math.min(1, half);
        cells[sec][idx].total += 1;
        cells[sec][idx].present += 1 - absent;
      });
    });
    var areas = (App.CONFIG.AREAS || []).map(function (a) {
      var aw = wards.filter(function (w) { return w.areaId === a.id; });
      var totals = days.map(function (iso, idx) {
        var t = { present: 0, total: 0, alert: false };
        aw.forEach(function (w) {
          var c = cells[w.id][idx];
          t.present += c.present;
          t.total += c.total;
          if (minBySector[w.id] && c.total > 0 && c.present < minBySector[w.id]) t.alert = true;
        });
        return t;
      });
      return {
        meta: a,
        totals: totals,
        wards: aw.map(function (w) {
          return {
            meta: w,
            min: minBySector[w.id] || 0,
            cells: cells[w.id].map(function (c) {
              return { present: c.present, total: c.total, alert: !!minBySector[w.id] && c.total > 0 && c.present < minBySector[w.id] };
            })
          };
        })
      };
    });
    return { days: days, truncated: truncated, areas: areas };
  }

  function fmtFte(n) {
    return (Math.round(n * 10) / 10).toString().replace('.', ',');
  }

  function renderCoverage() {
    if (loading || loadError || !lastData) return '';
    var cov = buildCoverage(lastData);
    if (!cov.days.length) {
      return '<div class="card"><div class="card-header"><h3 class="card-title">Cobertura por área</h3></div><p style="margin:0;">Não há dias úteis no período escolhido.</p></div>';
    }
    var head = '<tr><th scope="col">Área / Enfermaria</th>' + cov.days.map(function (iso) {
      return '<th scope="col">' + D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)] + '<br>' + iso.slice(8, 10) + '/' + iso.slice(5, 7) + '</th>';
    }).join('') + '</tr>';
    function cell(c) {
      var cls = 'cov-cell' + (c.alert ? ' cov-alert' : '');
      var title = fmtFte(c.present) + ' presentes de ' + c.total + (c.alert ? ' (abaixo do mínimo)' : '');
      return '<td class="' + cls + '" title="' + App.escapeHtml(title) + '">' + (c.total ? fmtFte(c.present) + '<small>/' + c.total + '</small>' : '—') + '</td>';
    }
    var body = cov.areas.map(function (a) {
      var row = '<tr class="cov-area-row"><th scope="row"><span class="team-area-dot" style="background:' + App.escapeHtml(a.meta.color) + ';"></span>' + App.escapeHtml(a.meta.name) + '</th>' +
        a.totals.map(cell).join('') + '</tr>';
      if (ui.covByWard) {
        row += a.wards.map(function (w) {
          return '<tr class="cov-ward-row"><th scope="row">' + App.escapeHtml(w.meta.label) + (w.min ? ' <small>(mín. ' + w.min + ')</small>' : '') + '</th>' +
            w.cells.map(cell).join('') + '</tr>';
        }).join('');
      }
      return row;
    }).join('');
    return '<div class="card">' +
      '<div class="card-header"><h3 class="card-title">Cobertura por área (presentes em dias úteis)</h3>' +
      '<label class="cov-toggle"><input type="checkbox" id="sv-cov-ward"' + (ui.covByWard ? ' checked' : '') + '> Por enfermaria</label></div>' +
      '<p style="margin:0 0 10px;color:var(--text-muted);font-size:13px;">Cada célula mostra os presentes (meio dia de ausência conta 0,5) sobre o total de pessoas colocadas, sem alunos. A vermelho: enfermaria abaixo do mínimo definido nas Regras de Cobertura (categoria Total), ou área com alguma enfermaria nessa situação.' +
      (cov.truncated ? ' Mostram-se apenas os primeiros ' + MAX_COVERAGE_DAYS + ' dias úteis do período.' : '') + '</p>' +
      '<div class="table-wrap"><table class="data-table cov-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '</div>';
  }

  function periodLabel(p) {
    if (p === 'morning') return 'Manhã';
    if (p === 'afternoon') return 'Tarde';
    return 'Dia inteiro';
  }

  function renderAreas() {
    if (loading) return '<div class="card"><p style="margin:0;">A carregar…</p></div>';
    if (loadError) return '<div class="card"><p style="margin:0;color:var(--danger);">' + App.escapeHtml(loadError) + '</p></div>';
    if (!lastData) return '';
    var myArea = App.Store.Permissions.getMyArea();
    return '<div class="servico-grid">' + buildSummary(lastData).map(function (x) {
      var rows = x.rows.length ? x.rows.map(function (r) {
        return '<tr>' +
          '<td>' + App.escapeHtml(App.formatMemberName(r.member)) + '</td>' +
          '<td>' + App.escapeHtml(App.getSectorMeta(r.sector).label) + '</td>' +
          '<td>' + App.escapeHtml((App.getCategoryMeta(r.member.category) || {}).short || r.member.category) + '</td>' +
          '<td>' + App.escapeHtml(r.absence.reason) + '</td>' +
          '<td>' + D.formatDatePT(r.absence.startDate) + (r.absence.endDate !== r.absence.startDate ? ' a ' + D.formatDatePT(r.absence.endDate) : '') +
            (r.absence.period && r.absence.period !== 'full' ? ' (' + periodLabel(r.absence.period) + ')' : '') + '</td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="5"><em>Sem ausências aprovadas neste período.</em></td></tr>';
      return '<div class="card servico-area' + (x.meta.isGroup ? ' servico-area-wide' : '') + (x.meta.id === myArea ? ' servico-area-mine' : '') + '" style="border-top:4px solid ' + App.escapeHtml(x.meta.color) + ';">' +
        '<div class="card-header servico-area-header">' +
        (x.meta.badge ? '<img src="' + App.escapeHtml(x.meta.badge) + '" alt="" class="servico-area-badge' + (x.meta.isGroup ? ' servico-area-badge-square' : '') + '">' : '') +
        '<div class="servico-area-title"><h3 class="card-title">' + App.escapeHtml(x.meta.name) + (x.meta.id === myArea ? ' <small>(a sua área)</small>' : '') + '</h3>' +
        '<small>' + App.escapeHtml((App.CONFIG.SECTORS || []).filter(function (s) { return App.getSectorGroupKey(s.id) === x.meta.id; }).map(function (s) { return s.label; }).join(' · ')) + '</small></div>' +
        '<div class="servico-kpis"><span><strong>' + x.total + '</strong> pessoas</span><span><strong>' + x.absentToday + '</strong> ausentes em ' + D.formatDatePT(ui.start) + '</span></div>' +
        '</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Pessoa</th><th>Enfermaria</th><th>Cat.</th><th>Motivo</th><th>Datas</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function render() {
    ensureRange();
    return (
      '<div class="card">' +
      '  <div class="card-header"><h3 class="card-title">Serviço de Medicina Interna — ausências por área</h3></div>' +
      '  <p style="margin:0 0 10px;color:var(--text-muted);font-size:13px;">Mostra apenas ausências aprovadas. Por privacidade, baixas e licenças surgem sempre como «Ausência»; nas áreas que não coordena, todas as ausências surgem como «Ausência», sem o motivo. Os dados detalhados de cada pessoa continuam reservados à respectiva área.</p>' +
      '  <div class="toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
      '    <div class="form-field"><label for="sv-start">De</label><input type="date" id="sv-start" class="input" value="' + ui.start + '"></div>' +
      '    <div class="form-field"><label for="sv-end">Até</label><input type="date" id="sv-end" class="input" value="' + ui.end + '"></div>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="today">Hoje</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="week">Próximos 7 dias</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="month">Próximos 30 dias</button>' +
      '  </div>' +
      '</div>' +
      '<div id="servico-areas">' + renderAreas() + '</div>' +
      '<div id="servico-coverage">' + renderCoverage() + '</div>'
    );
  }

  async function load(container) {
    loading = true;
    loadError = '';
    var target = container.querySelector('#servico-areas');
    if (target) target.innerHTML = renderAreas();
    try {
      lastData = await App.Store.getServiceOverview(ui.start, ui.end);
    } catch (err) {
      lastData = null;
      loadError = 'Não foi possível obter a vista do Serviço: ' + (err && err.message ? err.message : err);
    }
    loading = false;
    target = container.querySelector('#servico-areas');
    if (target) target.innerHTML = renderAreas();
    renderCoverageInto(container);
  }

  function renderCoverageInto(container) {
    var covEl = container.querySelector('#servico-coverage');
    if (!covEl) return;
    covEl.innerHTML = renderCoverage();
    var chk = covEl.querySelector('#sv-cov-ward');
    if (chk) {
      chk.addEventListener('change', function () {
        ui.covByWard = chk.checked;
        renderCoverageInto(container);
      });
    }
  }

  function bind(container) {
    var startInp = container.querySelector('#sv-start');
    var endInp = container.querySelector('#sv-end');
    function onChange() {
      if (!startInp.value || !endInp.value || endInp.value < startInp.value) return;
      ui.start = startInp.value;
      ui.end = endInp.value;
      load(container);
    }
    startInp.addEventListener('change', onChange);
    endInp.addEventListener('change', onChange);
    Array.prototype.forEach.call(container.querySelectorAll('[data-sv-range]'), function (btn) {
      btn.addEventListener('click', function () {
        var today = D.todayISO();
        var k = btn.getAttribute('data-sv-range');
        ui.start = today;
        ui.end = k === 'today' ? today : D.addDaysISO(today, k === 'week' ? 6 : 29);
        startInp.value = ui.start;
        endInp.value = ui.end;
        load(container);
      });
    });
    load(container);
  }

  App.Views = App.Views || {};
  App.Views.Servico = { render: render, bind: bind };
})(window);
