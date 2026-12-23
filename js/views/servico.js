(function (global) {
  'use strict';

  // Vista «Serviço»: quem está ausente em cada área do Serviço de Medicina Interna.
  // Disponível para Administradores e Coordenadores de Área. Usa a função get_service_overview
  // (nome, categoria, enfermaria e ausências aprovadas, com o motivo; v3.1.0). Quem saiu de uma noite de urgência
  // conta como ausente no dia útil seguinte (Store.getNightRestOnDay).
  var App = global.App = global.App || {};
  var D = App.Dates;

  var ui = { start: null, end: null, covByWard: false, covByCat: true, tab: 'geral', expanded: {} };
  var MAX_ROWS = 5;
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

  function fullDayOn(data, memberId, iso) {
    return data.absences.some(function (a) { return a.memberId === memberId && a.startDate <= iso && a.endDate >= iso && (a.period || 'full') === 'full'; });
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
    var rest = App.Store.getNightRestOnDay(today).filter(function (r) { return !fullDayOn(data, r.memberId, today); });
    data.absences.concat(rest).forEach(function (a) {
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

  // Painel de cobertura: presentes (em equivalentes a tempo inteiro) por área e enfermaria em cada dia útil,
  // no total e por categoria (Especialistas, IFE, IFG). Não conta alunos; meio dia de ausência conta 0,5.
  // Assinala a vermelho as células abaixo do mínimo definido em «Regras de Cobertura» (por categoria ou total)
  // e, nas linhas de área, as que têm alguma enfermaria nessa situação.
  var COV_CATS = [
    { id: 'Especialista', label: 'Especialistas' },
    { id: 'Interno Formação Específica', label: 'IFE' },
    { id: 'Interno Formação Geral', label: 'IFG' }
  ];
  var COV_KEYS = ['TOTAL'].concat(COV_CATS.map(function (c) { return c.id; }));

  function buildCoverage(data) {
    var customHolidays = (App.Store.getState().settings || {}).customHolidays || [];
    var days = D.eachDayBetween(ui.start, ui.end).filter(function (iso) { return D.isWorkingDay(iso, customHolidays); });
    var truncated = days.length > MAX_COVERAGE_DAYS;
    if (truncated) days = days.slice(0, MAX_COVERAGE_DAYS);
    var minRule = {};
    (data.rules || []).forEach(function (r) {
      minRule[r.sector + '|' + (r.category || 'TOTAL')] = Number(r.minPresent) || 0;
    });
    var absByMember = {};
    data.absences.forEach(function (a) { (absByMember[a.memberId] = absByMember[a.memberId] || []).push(a); });
    days.forEach(function (iso) {
      App.Store.getNightRestOnDay(iso).forEach(function (r) {
        if (!fullDayOn(data, r.memberId, iso)) (absByMember[r.memberId] = absByMember[r.memberId] || []).push(r);
      });
    });
    var wards = (App.CONFIG.SECTORS || []).filter(function (s) { return s.areaId && !s.isCoordination; });
    function emptyRow() { return days.map(function () { return { present: 0, total: 0, p: [], a: [] }; }); }
    var cells = {};
    var dirCells = emptyRow();
    wards.forEach(function (w) {
      cells[w.id] = {};
      COV_KEYS.forEach(function (k) { cells[w.id][k] = emptyRow(); });
    });
    data.members.forEach(function (m) {
      if (App.isStudentCategory(m.category)) return;
      days.forEach(function (iso, idx) {
        if (m.stayStartDate && m.stayStartDate > iso) return;
        if (m.stayEndDate && m.stayEndDate < iso) return;
        var sec = sectorOn(data.assignments, m, iso);
        var isDir = App.isDirSector(sec);
        if (!cells[sec] && !isDir) return;
        var full = false;
        var half = 0;
        var absTxt = [];
        (absByMember[m.id] || []).forEach(function (a) {
          if (a.startDate > iso || a.endDate < iso) return;
          if (!a.period || a.period === 'full') full = true; else half += 0.5;
          absTxt.push((a.reason || 'Ausência') + (a.period && a.period !== 'full' ? ', ' + periodLabel(a.period).toLowerCase() : ''));
        });
        var pres = 1 - (full ? 1 : Math.min(1, half));
        // Nomes para o pop-up: presentes a verde, ausentes a vermelho (meio dia surge nas duas listas).
        var name = App.formatMemberName(m);
        var catShort = (App.getCategoryMeta(m.category) || {}).short || m.category;
        var pEntry = pres > 0 ? { n: name, c: catShort, x: pres < 1 ? 'meio dia' : '' } : null;
        var aEntry = pres < 1 ? { n: name, c: catShort, x: absTxt.join('; ') } : null;
        function addTo(c) {
          c.total += 1;
          c.present += pres;
          if (pEntry) c.p.push(pEntry);
          if (aEntry) c.a.push(aEntry);
        }
        if (isDir) {
          addTo(dirCells[idx]);
          return;
        }
        ['TOTAL', m.category].forEach(function (k) {
          if (!cells[sec][k]) return;
          addTo(cells[sec][k][idx]);
        });
      });
    });
    // (v3.0.2) Uma enfermaria com mínimo definido e ninguém colocado também está abaixo do mínimo.
    var hasTeam = data.members.length > 0;
    function wardRow(w, k) {
      var min = minRule[w.id + '|' + k] || 0;
      return {
        min: min,
        cells: cells[w.id][k].map(function (c) {
          return { present: c.present, total: c.total, p: c.p, a: c.a, alert: !!min && hasTeam && c.present < min };
        })
      };
    }
    var areas = (App.CONFIG.AREAS || []).map(function (a) {
      var aw = wards.filter(function (w) { return w.areaId === a.id; });
      var wardData = aw.map(function (w) {
        var rows = {};
        COV_KEYS.forEach(function (k) { rows[k] = wardRow(w, k); });
        return { meta: w, rows: rows };
      });
      var areaRows = {};
      COV_KEYS.forEach(function (k) {
        areaRows[k] = days.map(function (iso, idx) {
          var t = { present: 0, total: 0, alert: false, p: [], a: [] };
          wardData.forEach(function (wd) {
            var c = wd.rows[k].cells[idx];
            t.present += c.present;
            t.total += c.total;
            t.p = t.p.concat(c.p);
            t.a = t.a.concat(c.a);
            if (c.alert) t.alert = true;
          });
          return t;
        });
      });
      // A linha Total da área fica a vermelho se alguma enfermaria estiver abaixo de qualquer mínimo.
      areaRows.TOTAL.forEach(function (t, idx) {
        COV_KEYS.forEach(function (k) { if (areaRows[k][idx].alert) t.alert = true; });
      });
      return { meta: a, rows: areaRows, wards: wardData };
    });
    var dirMin = minRule['Direção|TOTAL'] || 0;
    var dir = {
      min: dirMin,
      cells: dirCells.map(function (c) { return { present: c.present, total: c.total, p: c.p, a: c.a, alert: !!dirMin && hasTeam && c.present < dirMin }; })
    };
    return { days: days, truncated: truncated, areas: areas, dir: dir };
  }

  function fmtFte(n) {
    return (Math.round(n * 10) / 10).toString().replace('.', ',');
  }

  function renderCoverage() {
    if (loading || loadError || !lastData) return '';
    var cov = buildCoverage(lastData);
    var tipCells = [];
    if (!cov.days.length) {
      return '<div class="card"><div class="card-header"><h3 class="card-title">Cobertura por área</h3></div><p style="margin:0;">Não há dias úteis no período escolhido.</p></div>';
    }
    var head = '<tr><th scope="col">Área / Enfermaria</th>' + cov.days.map(function (iso) {
      return '<th scope="col">' + D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)] + '<br>' + iso.slice(8, 10) + '/' + iso.slice(5, 7) + '</th>';
    }).join('') + '</tr>';
    function cell(c, label, idx) {
      var cls = 'cov-cell' + (c.alert ? ' cov-alert' : '');
      if (!c.total && !c.alert) return '<td class="' + cls + '">—</td>';
      tipCells.push({ c: c, label: label, iso: cov.days[idx] });
      return '<td class="' + cls + '" data-rich-tip="cov:' + (tipCells.length - 1) + '">' + fmtFte(c.present) + '<small>/' + c.total + '</small></td>';
    }
    function catRows(rows, cls, minOf, rowLabel) {
      if (!ui.covByCat) return '';
      return COV_CATS.map(function (c) {
        var min = minOf ? minOf(c.id) : 0;
        return '<tr class="' + cls + '"><th scope="row">' + App.escapeHtml(c.label) + (min ? ' <small>(mín. ' + min + ')</small>' : '') + '</th>' +
          rows[c.id].map(function (x, i) { return cell(x, (rowLabel || '') + ' · ' + c.label, i); }).join('') + '</tr>';
      }).join('');
    }
    var dirRow = '<tr class="cov-area-row"><th scope="row"><span class="team-area-dot" style="background:#475569;"></span>Direção e Coordenações' +
      (cov.dir.min ? ' <small>(mín. ' + cov.dir.min + ')</small>' : '') + '</th>' + cov.dir.cells.map(function (x, i) { return cell(x, 'Direção e Coordenações', i); }).join('') + '</tr>';
    var body = dirRow + cov.areas.map(function (a) {
      var html = '<tr class="cov-area-row"><th scope="row"><span class="team-area-dot" style="background:' + App.escapeHtml(a.meta.color) + ';"></span>' + App.escapeHtml(a.meta.name) + (ui.covByCat ? ' <small>(total)</small>' : '') + '</th>' +
        a.rows.TOTAL.map(function (x, i) { return cell(x, a.meta.name, i); }).join('') + '</tr>';
      html += catRows(a.rows, 'cov-cat-row', null, a.meta.name);
      if (ui.covByWard) {
        html += a.wards.map(function (w) {
          var totalCells = w.rows.TOTAL.cells;
          var catAlert = totalCells.map(function (c, idx) {
            return COV_CATS.some(function (k) { return w.rows[k.id].cells[idx].alert; });
          });
          var r = '<tr class="cov-ward-row"><th scope="row">' + App.escapeHtml(w.meta.label) + (w.rows.TOTAL.min ? ' <small>(mín. ' + w.rows.TOTAL.min + ')</small>' : '') + '</th>' +
            totalCells.map(function (c, idx) { return cell({ present: c.present, total: c.total, p: c.p, a: c.a, alert: c.alert || (!ui.covByCat && catAlert[idx]) }, w.meta.label, idx); }).join('') + '</tr>';
          var wardCatCells = {};
          COV_CATS.forEach(function (k) { wardCatCells[k.id] = w.rows[k.id].cells; });
          r += catRows(wardCatCells, 'cov-ward-cat-row', function (k) { return w.rows[k].min; }, w.meta.label);
          return r;
        }).join('');
      }
      return html;
    }).join('');
    lastTipCells = tipCells;
    return '<div class="card">' +
      '<div class="card-header"><h3 class="card-title">Cobertura por área (presentes em dias úteis)</h3>' +
      '<div class="cov-toggles">' +
      '<label class="cov-toggle"><input type="checkbox" id="sv-cov-cat"' + (ui.covByCat ? ' checked' : '') + '> Por categoria</label>' +
      '<label class="cov-toggle"><input type="checkbox" id="sv-cov-ward"' + (ui.covByWard ? ' checked' : '') + '> Por enfermaria</label>' +
      '</div></div>' +
      '<p style="margin:0 0 10px;color:var(--text-muted);font-size:13px;">Cada célula mostra os presentes (meio dia de ausência conta 0,5) sobre o total de pessoas colocadas, sem alunos; quem fez a noite na véspera não conta como presente; com «Por categoria», cada área e enfermaria tem também as linhas de Especialistas, IFE e IFG. A vermelho: abaixo do mínimo definido nas Regras de Cobertura (por categoria ou total); nas linhas de área, alguma enfermaria nessa situação.' +
      ' Passe o cursor sobre um número para ver quem está presente (verde) e ausente (vermelho).' +
      (cov.truncated ? ' Mostram-se apenas os primeiros ' + MAX_COVERAGE_DAYS + ' dias úteis do período.' : '') + '</p>' +
      '<div class="table-wrap"><table class="data-table cov-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '</div>';
  }

  var lastTipCells = [];

  function namesList(list, cls) {
    if (!list.length) return '<div class="rt-names" style="color:#94a3b8;">ninguém</div>';
    var sorted = list.slice().sort(function (x, y) { return x.n.localeCompare(y.n, 'pt'); });
    return '<div class="rt-names"' + (sorted.length > 12 ? ' style="columns:2;column-gap:18px;"' : '') + '>' + sorted.map(function (e) {
      return '<div class="' + cls + '">' + App.escapeHtml(e.n) + ' <small style="opacity:.75;">(' + App.escapeHtml(e.c) + (e.x ? ' · ' + App.escapeHtml(e.x) : '') + ')</small></div>';
    }).join('') + '</div>';
  }

  if (App.RichTips) {
    App.RichTips.register('cov', function (arg) {
      var t = lastTipCells[Number(arg)];
      if (!t) return '';
      var c = t.c;
      return '<div class="rt-title">' + App.escapeHtml(t.label) + ' · ' + D.formatDatePT(t.iso) + '</div>' +
        '<div style="font-size:12px;">' + fmtFte(c.present) + ' presentes de ' + c.total + (c.alert ? ' <strong style="color:#f87171;">(abaixo do mínimo)</strong>' : '') + '</div>' +
        '<div class="rt-sec rt-present-title">Presentes (' + c.p.length + ')</div>' + namesList(c.p, 'rt-present') +
        '<div class="rt-sec rt-absent-title">Ausentes (' + c.a.length + ')</div>' + namesList(c.a, 'rt-absent');
    });
  }

  // Data curta (dd/mm) para as tabelas compactas das áreas; a data completa fica no título.
  function shortDate(iso) {
    return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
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
    var Perm = App.Store.Permissions;
    var regularIdx = 0;
    return '<div class="servico-grid">' + buildSummary(lastData).map(function (x) {
      var showAll = !!ui.expanded[x.meta.id];
      var visibleRows = showAll ? x.rows : x.rows.slice(0, MAX_ROWS);
      var hidden = x.rows.length - visibleRows.length;
      // Posição na grelha larga: Direção em cima à esquerda; as quatro primeiras áreas em 2×2 à direita;
      // as restantes (p. ex. «Área Autónoma») por baixo da Direção.
      var posCls = '';
      if (!x.meta.isGroup) {
        posCls = regularIdx < 4 ? ' sv-pos-' + regularIdx : ' sv-pos-extra';
        regularIdx += 1;
      }
      var rows = x.rows.length ? visibleRows.map(function (r) {
        return '<tr>' +
          '<td>' + App.escapeHtml(App.formatMemberName(r.member)) + '</td>' +
          '<td>' + App.escapeHtml(App.getSectorMeta(r.sector).label) + '</td>' +
          '<td>' + App.escapeHtml((App.getCategoryMeta(r.member.category) || {}).short || r.member.category) + '</td>' +
          '<td>' + App.escapeHtml(r.absence.reason) + '</td>' +
          '<td class="sv-dates" title="' + D.formatDatePT(r.absence.startDate) + (r.absence.endDate !== r.absence.startDate ? ' a ' + D.formatDatePT(r.absence.endDate) : '') + '">' +
            shortDate(r.absence.startDate) + (r.absence.endDate !== r.absence.startDate ? '–' + shortDate(r.absence.endDate) : '') +
            (r.absence.period && r.absence.period !== 'full' ? ' (' + periodLabel(r.absence.period) + ')' : '') + '</td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="5"><em>Sem ausências aprovadas neste período.</em></td></tr>';
      var moreBtn = x.rows.length > MAX_ROWS
        ? '<button type="button" class="more-toggle" data-sv-more="' + App.escapeHtml(x.meta.id) + '" aria-expanded="' + showAll + '">' +
          (showAll ? '▴ Mostrar só as primeiras ' + MAX_ROWS : '▾ Mostrar todas (mais ' + hidden + ')') + '</button>'
        : '';
      return '<div class="card servico-area' + (x.meta.isGroup ? ' servico-area-wide' : '') + posCls + (Perm.hasArea(x.meta.id) ? ' servico-area-mine' : '') + '" style="border-top:4px solid ' + App.escapeHtml(x.meta.color) + ';">' +
        '<div class="card-header servico-area-header">' +
        (x.meta.badge ? '<img src="' + App.escapeHtml(x.meta.badge) + '" alt="" class="servico-area-badge' + (x.meta.isGroup ? ' servico-area-badge-square' : '') + '">' : '') +
        '<div class="servico-area-title"><h3 class="card-title">' + App.escapeHtml(x.meta.name) + (Perm.hasArea(x.meta.id) ? ' <small>(' + (Perm.getMyAreas().length > 1 ? 'uma das suas áreas' : 'a sua área') + ')</small>' : '') + '</h3>' +
        '<small>' + App.escapeHtml((App.CONFIG.SECTORS || []).filter(function (s) { return App.getSectorGroupKey(s.id) === x.meta.id; }).map(function (s) { return s.label; }).join(' · ')) + '</small></div>' +
        '<div class="servico-kpis"><span><strong>' + x.total + '</strong> pessoas</span><span><strong>' + x.absentToday + '</strong> ausentes em ' + D.formatDatePT(ui.start) + '</span></div>' +
        '</div>' +
        '<div class="table-wrap"><table class="data-table sv-abs-table cards"><thead><tr><th>Pessoa</th><th>Enfermaria</th><th>Cat.</th><th>Motivo</th><th>Datas</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        moreBtn +
        '</div>';
    }).join('') + '</div>';
  }

  function render() {
    ensureRange();
    return (
      '<div class="card">' +
      '  <div class="card-header"><h3 class="card-title">Serviço de Medicina Interna — ausências por área</h3></div>' +
      '  <p style="margin:0 0 10px;color:var(--text-muted);font-size:13px;">Mostra as ausências aprovadas, com o motivo, e quem está em descanso após uma noite de urgência na data inicial. O detalhe de cada ausência está nos Calendários.</p>' +
      '  <div class="toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
      '    <div class="form-field"><label for="sv-start">De</label><input type="date" id="sv-start" class="input" value="' + ui.start + '"></div>' +
      '    <div class="form-field"><label for="sv-end">Até</label><input type="date" id="sv-end" class="input" value="' + ui.end + '"></div>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="today">Hoje</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="week">Próximos 7 dias</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" data-sv-range="month">Próximos 30 dias</button>' +
      '  </div>' +
      '</div>' +
      '<div class="inner-tabs" role="tablist" style="margin-top:16px;">' +
      '  <button type="button" role="tab" class="inner-tab' + (ui.tab === 'geral' ? ' active' : '') + '" data-sv-tab="geral" aria-selected="' + (ui.tab === 'geral') + '">Visão Geral</button>' +
      '  <button type="button" role="tab" class="inner-tab' + (ui.tab === 'cobertura' ? ' active' : '') + '" data-sv-tab="cobertura" aria-selected="' + (ui.tab === 'cobertura') + '">Cobertura por Área</button>' +
      '</div>' +
      '<div id="servico-areas"' + (ui.tab === 'geral' ? '' : ' hidden') + '>' + renderAreas() + '</div>' +
      '<div id="servico-coverage"' + (ui.tab === 'cobertura' ? '' : ' hidden') + '>' + renderCoverage() + '</div>'
    );
  }

  async function load(container) {
    loading = true;
    loadError = '';
    renderAreasInto(container);
    try {
      lastData = await App.Store.getServiceOverview(ui.start, ui.end);
    } catch (err) {
      lastData = null;
      loadError = 'Não foi possível obter a vista do Serviço: ' + (err && err.message ? err.message : err);
    }
    loading = false;
    renderAreasInto(container);
    renderCoverageInto(container);
  }

  function renderAreasInto(container) {
    var target = container.querySelector('#servico-areas');
    if (!target) return;
    target.innerHTML = renderAreas();
    Array.prototype.forEach.call(target.querySelectorAll('[data-sv-more]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-sv-more');
        ui.expanded[id] = !ui.expanded[id];
        renderAreasInto(container);
      });
    });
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
    var chkCat = covEl.querySelector('#sv-cov-cat');
    if (chkCat) {
      chkCat.addEventListener('change', function () {
        ui.covByCat = chkCat.checked;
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
    Array.prototype.forEach.call(container.querySelectorAll('[data-sv-tab]'), function (btn) {
      btn.addEventListener('click', function () {
        ui.tab = btn.getAttribute('data-sv-tab') === 'cobertura' ? 'cobertura' : 'geral';
        Array.prototype.forEach.call(container.querySelectorAll('[data-sv-tab]'), function (b) {
          var on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        container.querySelector('#servico-areas').hidden = ui.tab !== 'geral';
        container.querySelector('#servico-coverage').hidden = ui.tab !== 'cobertura';
      });
    });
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
  App.Views.Servico = { render: render, bind: bind, namesList: namesList };
})(window);
