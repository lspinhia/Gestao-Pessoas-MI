(function (global) {
  'use strict';

  // Mapa Temporal (Gantt) de Internos e de Alunos (v2.19.0): um só modelo serve o ecrã e as
  // exportações (PDF, XLSX e CSV), para que os números sejam sempre os mesmos.
  //
  // Contagem mensal «presentes/alocados»:
  //  - alocado: a permanência da pessoa abrange algum dia do mês;
  //  - presente: esteve ao serviço em mais de metade dos dias úteis do mês em que esteve alocada,
  //    descontadas todas as ausências aprovadas (os estágios externos são ausências; os internos não);
  //  - enfermaria: em cada mês, aquela onde a pessoa passou mais dias (histórico de colocações).
  var App = global.App = global.App || {};
  var D = App.Dates;

  var IFE = 'Interno Formação Específica';
  var IFG = 'Interno Formação Geral';
  var RULE_NOTE = 'x/y = presentes/alocados. Presente: esteve ao serviço em mais de metade dos dias úteis do mês em que esteve alocado (descontadas todas as ausências aprovadas). Cada pessoa conta, em cada mês, na enfermaria onde passou mais dias.';

  function esc(s) { return App.escapeHtml(s == null ? '' : String(s)); }

  function emptyMonths() {
    var out = [];
    for (var i = 0; i < 12; i++) out.push({ present: 0, total: 0 });
    return out;
  }

  function addTo(months, mo, cell) {
    months[mo].total += 1;
    if (cell.present) months[mo].present += 1;
  }

  function ratio(c) { return c.present + '/' + c.total; }

  function monthsOf(year) {
    var holidays = (App.Store.getState().settings || {}).customHolidays || [];
    var out = [];
    for (var mo = 0; mo < 12; mo++) {
      var start = year + '-' + D.pad2(mo + 1) + '-01';
      var end = year + '-' + D.pad2(mo + 1) + '-' + D.pad2(D.daysInMonth(year, mo));
      out.push({
        start: start, end: end,
        workDays: D.eachDayBetween(start, end).filter(function (iso) { return D.isWorkingDay(iso, holidays); })
      });
    }
    return out;
  }

  // Fracção do dia em que a pessoa esteve ausente (0, 0.5 ou 1).
  function absentFactor(iso, absences, rotations) {
    var morning = false;
    var afternoon = false;
    for (var i = 0; i < absences.length; i++) {
      var a = absences[i];
      if (a.startDate > iso || a.endDate < iso) continue;
      if (a.period === 'morning') morning = true;
      else if (a.period === 'afternoon') afternoon = true;
      else return 1;
    }
    for (var j = 0; j < rotations.length; j++) {
      var r = rotations[j];
      if (r.rotationType === 'externo' && r.startDate <= iso && r.endDate >= iso) return 1;
    }
    return (morning ? 0.5 : 0) + (afternoon ? 0.5 : 0);
  }

  function buildCell(member, month, absences, rotations) {
    var inStay = App.Store.isMemberActiveInRange(member, month.start, month.end);
    var from = inStay && member.stayStartDate > month.start ? member.stayStartDate : month.start;
    var to = inStay && member.stayEndDate && member.stayEndDate < month.end ? member.stayEndDate : month.end;
    var cell = {
      inStay: inStay, present: false, workDays: 0, presentDays: 0,
      sector: App.Store.getMemberMainSector(member, from, to) || 'Sem Sector',
      rotations: rotations.filter(function (r) { return r.endDate >= month.start && r.startDate <= month.end; })
    };
    if (!inStay) return cell;
    month.workDays.forEach(function (iso) {
      if (iso < from || iso > to) return;
      cell.workDays += 1;
      cell.presentDays += 1 - absentFactor(iso, absences, cell.rotations);
    });
    // Sem dias úteis no período (por exemplo, permanência só num fim-de-semana): não há ausência a descontar.
    cell.present = cell.workDays === 0 || cell.presentDays * 2 > cell.workDays;
    return cell;
  }

  // opts: { kind: 'internos' | 'alunos', year, members, rotations, allowsSector(sectorId) }
  function build(opts) {
    var months = monthsOf(opts.year);
    var isInterns = opts.kind === 'internos';
    var ids = {};
    opts.members.forEach(function (m) { ids[m.id] = true; });
    function byMember(list) {
      var out = {};
      list.forEach(function (it) {
        if (ids[it.memberId]) (out[it.memberId] = out[it.memberId] || []).push(it);
      });
      return out;
    }
    var absences = byMember((App.Store.getState().absences || []).filter(function (a) {
      return a.status === 'aprovada' && a.endDate >= months[0].start && a.startDate <= months[11].end;
    }));
    var rotations = byMember(opts.rotations || []);

    var total = emptyMonths();
    var ife = emptyMonths();
    var ifg = emptyMonths();
    var bySector = {};

    opts.members.slice().sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    }).forEach(function (m) {
      var rows = {};
      months.forEach(function (month, mo) {
        var cell = buildCell(m, month, absences[m.id] || [], rotations[m.id] || []);
        if (!cell.inStay && !cell.rotations.length) return;
        if (!opts.allowsSector(cell.sector)) return;
        var group = bySector[cell.sector];
        if (!group) {
          group = bySector[cell.sector] = { sectorId: cell.sector, meta: App.getSectorMeta(cell.sector), rows: [], months: emptyMonths() };
        }
        var row = rows[cell.sector];
        if (!row) {
          row = rows[cell.sector] = { member: m, sectorId: cell.sector, cells: new Array(12).fill(null) };
          group.rows.push(row);
        }
        row.cells[mo] = cell;
        if (!cell.inStay) return;
        addTo(group.months, mo, cell);
        addTo(total, mo, cell);
        if (m.category === IFE) addTo(ife, mo, cell);
        else if (m.category === IFG) addTo(ifg, mo, cell);
      });
    });

    var groups = [];
    App.CONFIG.SECTORS.forEach(function (s) {
      if (bySector[s.id]) { groups.push(bySector[s.id]); delete bySector[s.id]; }
    });
    Object.keys(bySector).forEach(function (k) { groups.push(bySector[k]); });
    groups.forEach(function (g) {
      var n = g.rows.length;
      if (isInterns) {
        var nIfe = g.rows.filter(function (r) { return r.member.category === IFE; }).length;
        g.countLabel = n + (n === 1 ? ' interno' : ' internos') + ' · IFE: ' + nIfe + ' · IFG: ' + (n - nIfe);
      } else {
        g.countLabel = n + (n === 1 ? ' aluno' : ' alunos');
      }
    });

    return {
      kind: opts.kind,
      isInterns: isInterns,
      year: opts.year,
      title: 'Mapa Temporal de ' + (isInterns ? 'Internos' : 'Alunos'),
      personLabel: isInterns ? 'Interno' : 'Aluno',
      groups: groups,
      footers: isInterns
        ? [{ label: 'IFE no serviço', months: ife }, { label: 'IFG no serviço', months: ifg }, { label: 'Total Internos', months: total, strong: true }]
        : [{ label: 'Total Alunos', months: total, strong: true }]
    };
  }

  // Descrição curta da pessoa: tipologia (internos) ou faculdade e ano (alunos).
  function memberDetail(model, m) {
    if (model.isInterns) return App.getCategoryMeta(m.category).short;
    return (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim() + ' · ' + (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR).trim();
  }

  // ---------------------------------------------------------------------------
  // Ecrã
  // ---------------------------------------------------------------------------
  function ratioCells(months) {
    return months.map(function (c, mo) {
      return '<td class="gantt-ratio" title="' + esc(D.MONTH_NAMES[mo] + ': ' + c.present + ' presente(s) de ' + c.total + ' alocado(s)') + '">' + ratio(c) + '</td>';
    }).join('');
  }

  function personRow(model, row) {
    var m = row.member;
    var cells = row.cells.map(function (c) {
      if (!c) return '<td class="intern-gantt-cell"></td>';
      var bar = c.inStay
        ? '<div class="intern-stay-bar" title="' + esc('Permanência no sector · ' + D.formatNumberPT(c.presentDays) + ' de ' + c.workDays + ' dias úteis ao serviço' + (c.present ? '' : ' (não conta como presente)')) + '"></div>'
        : '';
      var chips = c.rotations.map(function (r) {
        return '<div class="intern-rot-chip ' + (r.rotationType === 'externo' ? 'intern-rot-ext' : 'intern-rot-int') + '" data-edit-rot="' + esc(r.id) + '" title="' +
          esc(r.title + ' (' + D.formatDatePT(r.startDate) + ' a ' + D.formatDatePT(r.endDate) + ')') + '">' + esc(r.title) + '</div>';
      }).join('');
      return '<td class="intern-gantt-cell"><div class="intern-gantt-stack">' + bar + chips + '</div></td>';
    }).join('');
    var sub = row.sectorId + ' · ' + memberDetail(model, m) +
      (model.isInterns && m.internStartDate ? ' · Início ' + D.formatDatePT(m.internStartDate) : '');
    return '<tr><td class="col-person">' + App.renderMemberLink(m) + '<br><small style="color:var(--text-light);">' + esc(sub) + '</small></td>' + cells + '</tr>';
  }

  // opts: { grouped, collapsed: { sectorId: bool }, toggleAttr, emptyText }
  function renderTable(model, opts) {
    var body = model.groups.map(function (g) {
      var isCollapsed = opts.grouped && !!opts.collapsed[g.sectorId];
      var header = !opts.grouped ? '' :
        '<tr class="sector-group-row" ' + opts.toggleAttr + '="' + esc(g.sectorId) + '" role="button" tabindex="0" aria-expanded="' + (isCollapsed ? 'false' : 'true') + '">' +
        '<td class="col-person">' +
        '  <span class="sector-group-chevron">' + (isCollapsed ? '▸' : '▾') + '</span> ' +
        '  <span class="badge" style="background:' + g.meta.bg + ';color:' + g.meta.color + ';">' + esc(g.meta.label) + '</span>' +
        '  <br><small class="sector-group-meta">' + esc(g.countLabel) + '</small>' +
        '</td>' + ratioCells(g.months) + '</tr>';
      return header + (isCollapsed ? '' : g.rows.map(function (r) { return personRow(model, r); }).join(''));
    }).join('');
    var foot = model.footers.map(function (f) {
      return '<tr' + (f.strong ? ' style="background:var(--surface-alt);font-weight:700;"' : '') + '><td class="col-person"><strong>' + esc(f.label) + '</strong></td>' + ratioCells(f.months) + '</tr>';
    }).join('');
    return (
      '<div class="gantt-wrap"><table class="gantt-table"><thead><tr><th class="col-person">' + model.personLabel + '</th>' +
      D.MONTH_SHORT.map(function (m) { return '<th>' + m + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + (body || '<tr><td colspan="13" class="empty-state">' + esc(opts.emptyText) + '</td></tr>') + '</tbody>' +
      '<tfoot>' + foot + '</tfoot></table></div>' +
      '<p class="gantt-note">' + esc(RULE_NOTE) + '</p>'
    );
  }

  // ---------------------------------------------------------------------------
  // CSV: presentes e alocados em linhas separadas, porque o Excel converte «8/12» numa data.
  // ---------------------------------------------------------------------------
  function cellText(c, withRotations) {
    if (!c) return '';
    var parts = c.inStay ? ['Permanência'] : [];
    c.rotations.forEach(function (r) {
      var kind = r.rotationType === 'externo' ? 'Estágio externo' : 'Estágio interno';
      var txt = withRotations ? kind + ': ' + r.title : kind;
      if (parts.indexOf(txt) < 0) parts.push(txt);
    });
    return parts.join(' + ');
  }

  function toCsv(model, opts) {
    var rows = [];
    function counts(label, sector, months) {
      rows.push([label, sector, '', 'Presentes'].concat(months.map(function (c) { return c.present; })));
      rows.push([label, sector, '', 'Alocados'].concat(months.map(function (c) { return c.total; })));
    }
    model.groups.forEach(function (g) {
      counts('Total do sector', g.meta.label, g.months);
      if (!opts.withPeople) return;
      g.rows.forEach(function (r) {
        rows.push([App.formatMemberName(r.member), g.meta.label, memberDetail(model, r.member), 'Mapa'].concat(r.cells.map(function (c) { return cellText(c, opts.withRotations); })));
      });
    });
    model.footers.forEach(function (f) { counts(f.label, '', f.months); });
    return {
      headers: [model.personLabel + ' / Total', 'Sector', model.isInterns ? 'Tipologia' : 'Faculdade / Ano', 'Indicador'].concat(D.MONTH_SHORT.map(function (m) { return m + ' ' + model.year; })),
      rows: rows
    };
  }

  // ---------------------------------------------------------------------------
  // Exportação (caixa de diálogo comum aos dois separadores)
  // ---------------------------------------------------------------------------
  function openExport(model, filtersText) {
    if (!model.groups.length) {
      App.UI.toast('Não há dados no mapa para exportar com estes filtros.', 'warning');
      return Promise.resolve(false);
    }
    function isMap(cfg) { return cfg.extras.content !== 'totais'; }
    var extras = [
      { id: 'content', label: 'Conteúdo', value: 'mapa', options: [{ value: 'mapa', label: 'Mapa completo com nomes' }, { value: 'totais', label: 'Só totais por sector' }] }
    ];
    if (model.isInterns) {
      extras.push({ id: 'rotations', label: 'Nomes dos estágios', value: 'sim', when: isMap, options: [{ value: 'sim', label: 'Incluir' }, { value: 'nao', label: 'Não incluir' }] });
    }
    extras.push({ id: 'pages', label: 'Páginas', value: 'seguidas', when: function (cfg) { return cfg.format === 'pdf' && isMap(cfg); },
      options: [{ value: 'seguidas', label: 'Sectores seguidos' }, { value: 'sector', label: 'Uma página por sector' }] });
    return App.PdfDialog.open({
      key: 'gantt-' + model.kind,
      title: 'Exportar — ' + model.title + ' (' + model.year + ')',
      intro: 'A exportação respeita os filtros do ecrã (ano, área, sector e pesquisa) e inclui os sectores recolhidos. As escolhas ficam memorizadas neste dispositivo.',
      hint: 'Dica: com muitos estágios, A3 horizontal dá mais espaço aos nomes.',
      formats: [{ value: 'pdf', label: 'PDF' }, { value: 'xlsx', label: 'XLSX (Excel)' }, { value: 'csv', label: 'CSV' }],
      extras: extras
    }).then(async function (cfg) {
      if (!cfg) return false;
      var opts = {
        withPeople: isMap(cfg),
        withRotations: cfg.extras.rotations !== 'nao',
        pagePerSector: cfg.extras.pages === 'sector',
        filtersText: filtersText
      };
      var base = 'mapa_temporal_' + model.kind + '_' + model.year;
      try {
        if (cfg.format === 'csv') {
          var csv = toCsv(model, opts);
          App.Store.exportCSV(base + '.csv', csv.headers, csv.rows);
        } else if (cfg.format === 'xlsx') {
          await App.XlsxExport.exportGanttXLSX(model, opts, base + '.xlsx');
        } else {
          App.PdfExport.withConfig(cfg, function () { App.PdfExport.exportGanttPDF(model, opts, base + '.pdf'); });
        }
        App.UI.toast('Mapa Temporal exportado para ' + cfg.format.toUpperCase() + '.', 'success');
        return true;
      } catch (err) {
        App.UI.toast('Erro ao exportar: ' + (err && err.message ? err.message : err), 'error');
        return false;
      }
    });
  }

  App.GanttMap = {
    RULE_NOTE: RULE_NOTE,
    build: build,
    ratio: ratio,
    memberDetail: memberDetail,
    renderTable: renderTable,
    toCsv: toCsv,
    openExport: openExport
  };
})(window);
