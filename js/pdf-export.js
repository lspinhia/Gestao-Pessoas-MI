(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var FOOTER_TEXT = (App.getCopyrightText && App.getCopyrightText()) || '© 2026 Luís Santos Pinheiro - desenvolvido com Antigravity e Claude Code';
  var TEAL = [15, 118, 110];
  var SLATE_DARK = [30, 41, 59];
  var SLATE_MUTED = [100, 116, 139];
  var BORDER_GRAY = [203, 213, 225];

  // Configuração escolhida na caixa de diálogo «Configurar PDF» (papel, orientação, tamanho do texto
  // e secções a incluir). Sem configuração activa, cada exportação usa as suas predefinições.
  var activeCfg = null;

  function withConfig(cfg, fn) {
    var prev = activeCfg;
    activeCfg = cfg || null;
    try {
      return fn();
    } finally {
      activeCfg = prev;
    }
  }

  // Verdadeiro se a secção deve ser incluída (por omissão, todas).
  function want(id) {
    return !activeCfg || !activeCfg.sections || activeCfg.sections[id] !== false;
  }

  function cfgValue(key, fallback) {
    return activeCfg && activeCfg[key] !== undefined && activeCfg[key] !== null && activeCfg[key] !== 'auto' ? activeCfg[key] : fallback;
  }

  // Ajusta larguras e tamanhos de letra de uma tabela ao papel/orientação e ao tamanho de texto escolhidos.
  function scaleTableOptions(doc, opts) {
    var fontScale = Number(cfgValue('fontScale', 1)) || 1;
    var pageW = doc.internal.pageSize.getWidth();
    var margin = opts.margin || {};
    var avail = pageW - (margin.left !== undefined ? margin.left : 12) - (margin.right !== undefined ? margin.right : 12);
    var cols = opts.columnStyles || {};
    var nCols = 0;
    var first = (opts.head && opts.head[0]) || (opts.body && opts.body[0]) || [];
    first.forEach(function (c) { nCols += (c && c.colSpan) ? c.colSpan : 1; });
    var fixed = 0;
    var freeCols = 0;
    for (var i = 0; i < nCols; i++) {
      var cs = cols[i] || {};
      if (typeof cs.cellWidth === 'number') fixed += cs.cellWidth;
      else if (typeof cs.minCellWidth === 'number') fixed += cs.minCellWidth;
      else freeCols += 1;
    }
    var need = fixed + freeCols * 8;
    var k = 1;
    if (fixed > 0 && need > avail) k = avail / need;
    else if (fixed > 0 && fontScale > 1 && freeCols === 0) k = Math.min(fontScale, avail / need);
    var fontK = fontScale * (k < 1 ? k : 1);
    if (k === 1 && fontK === 1) return opts;
    var out = Object.assign({}, opts);
    function scaleStyles(st) {
      if (!st) return st;
      var c = Object.assign({}, st);
      if (typeof c.fontSize === 'number') c.fontSize = Math.max(4, Math.round(c.fontSize * fontK * 10) / 10);
      if (typeof c.cellWidth === 'number') c.cellWidth = c.cellWidth * k;
      if (typeof c.minCellWidth === 'number') c.minCellWidth = c.minCellWidth * k;
      return c;
    }
    out.styles = scaleStyles(Object.assign({ fontSize: 7.5 }, opts.styles || {}));
    if (opts.headStyles) out.headStyles = scaleStyles(opts.headStyles);
    if (opts.bodyStyles) out.bodyStyles = scaleStyles(opts.bodyStyles);
    var newCols = {};
    Object.keys(cols).forEach(function (key) { newCols[key] = scaleStyles(cols[key]); });
    out.columnStyles = newCols;
    return out;
  }

  function createDoc(orientation) {
    var JsPdfCtor = (global.jspdf && global.jspdf.jsPDF) || global.jsPDF;
    if (!JsPdfCtor) {
      throw new Error('Biblioteca jsPDF não carregada.');
    }
    var doc = new JsPdfCtor({
      orientation: cfgValue('orientation', orientation || 'landscape'),
      unit: 'mm',
      format: cfgValue('paper', 'a4')
    });
    if (typeof doc.autoTable !== 'function') {
      throw new Error('Plugin jsPDF-AutoTable não carregado.');
    }
    var rawAutoTable = doc.autoTable;
    doc.autoTable = function (opts) {
      doc.__drawn = true;
      return rawAutoTable.call(doc, activeCfg ? scaleTableOptions(doc, opts) : opts);
    };
    return doc;
  }

  // Posição inicial de uma nova secção: topo da página se nada foi desenhado; senão, abaixo da
  // última tabela (ou numa página nova, se pedido).
  function sectionY(doc, newPage) {
    if (!doc.__drawn) return 29;
    if (newPage) {
      doc.addPage();
      return 29;
    }
    return (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : 22) + 7;
  }

  function hexToRgb(hex) {
    if (!hex || hex.charAt(0) !== '#') return [71, 85, 105];
    var clean = hex.slice(1);
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0
    ];
  }

  function nowStampPT() {
    var now = new Date();
    return D.formatDatePT(D.formatISO(now)) + ' ' + D.pad2(now.getHours()) + ':' + D.pad2(now.getMinutes());
  }

  // Garante compatibilidade estrita com fontes WinAnsi em jsPDF (sem emojis)
  function safePdfText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/⚠/g, '(!)')
      .replace(/⏳/g, '(P)')
      .replace(/🇵🇹/g, '[PT]')
      .replace(/✓/g, 'OK')
      .replace(/—/g, '-')
      .replace(/–/g, '-')
      .replace(/…/g, '...')
      .replace(/[\uD800-\uDFFF]/g, '');
  }

  function stampHeaderAndFooter(doc, title, subtitle, metaText) {
    var pageCount = doc.getNumberOfPages();
    var pageW = doc.internal.pageSize.getWidth();
    var pageH = doc.internal.pageSize.getHeight();
    var emitted = 'Emitido em ' + nowStampPT();

    for (var i = 1; i <= pageCount; i++) {
      doc.setPage(i);

      // Faixa de cabeçalho
      doc.setFillColor(TEAL[0], TEAL[1], TEAL[2]);
      doc.rect(0, 0, pageW, 18, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.text(safePdfText(title), 12, 8.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(safePdfText(subtitle || ''), 12, 13.8);

      doc.setFontSize(8);
      doc.text(safePdfText(emitted), pageW - 12, 8.2, { align: 'right' });

      // Sub-linha de filtros / contexto
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 18, pageW, 6.5, 'F');
      doc.setDrawColor(BORDER_GRAY[0], BORDER_GRAY[1], BORDER_GRAY[2]);
      doc.line(0, 24.5, pageW, 24.5);

      doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
      doc.setFontSize(7.5);
      doc.text(safePdfText(metaText || ''), 12, 22.3, { maxWidth: pageW - 24 });

      // Rodapé
      doc.setDrawColor(BORDER_GRAY[0], BORDER_GRAY[1], BORDER_GRAY[2]);
      doc.line(12, pageH - 10, pageW - 12, pageH - 10);
      doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(safePdfText(FOOTER_TEXT), 12, pageH - 5.5);
      doc.text('Página ' + i + ' de ' + pageCount, pageW - 12, pageH - 5.5, { align: 'right' });
    }
  }

  function baseTableOptions(startY) {
    return {
      startY: startY,
      margin: { top: 28, right: 12, bottom: 14, left: 12 },
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        overflow: 'linebreak'
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'left'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      }
    };
  }

  function drawSectionHeading(doc, y, text) {
    var pageH = doc.internal.pageSize.getHeight();
    if (y > pageH - 28) {
      doc.addPage();
      y = 29;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(TEAL[0], TEAL[1], TEAL[2]);
    doc.text(safePdfText(text), 12, y);
    return y + 3.5;
  }

  function getVisibleSectors() {
    if (App.Store && App.Store.Permissions && App.Store.Permissions.getVisibleSectors) {
      return App.Store.Permissions.getVisibleSectors();
    }
    return App.CONFIG.SECTORS;
  }

  function getGroupHierarchy(groupBy) {
    var isBySector = groupBy !== 'category';
    var visibleSectors = getVisibleSectors();
    var topDefs = isBySector
      ? visibleSectors.map(function (s) { return { id: s.id, label: 'Sector ' + s.label }; })
      : App.CONFIG.CATEGORIES.map(function (c) { return { id: c.id, label: c.label }; });
    var subDefs = isBySector
      ? App.CONFIG.CATEGORIES.map(function (c) { return { id: c.id, label: c.label }; })
      : visibleSectors.map(function (s) { return { id: s.id, label: 'Sector ' + s.label }; });
    return { isBySector: isBySector, topDefs: topDefs, subDefs: subDefs };
  }

  function formatFiltersSummary(options) {
    options = options || {};
    var filters = options.filters || {};
    var visibleSectors = getVisibleSectors();
    var parts = [];
    if (Array.isArray(filters.sectors)) {
      if (visibleSectors.length === 1) parts.push('Sector: ' + visibleSectors[0].label);
      else if (filters.sectors.length === visibleSectors.length) parts.push('Sectores: Todos');
      else if (filters.sectors.length === 0) parts.push('Sectores: Nenhum');
      else parts.push('Sectores: ' + filters.sectors.join(', '));
    } else if (!App.Flt.isAll(filters.sector)) {
      parts.push('Sector: ' + App.Flt.label(filters.sector));
    } else if (visibleSectors.length === 1) {
      parts.push('Sector: ' + visibleSectors[0].label);
    } else {
      parts.push('Sectores: Todos');
    }
    if (!App.Flt.isAll(filters.category)) parts.push('Categoria: ' + App.Flt.label(filters.category));
    if (!App.Flt.isAll(filters.memberId)) {
      parts.push('Pessoa: ' + App.Flt.label(filters.memberId, '', function (id) {
        var mem = App.Store.getMemberById(id);
        return mem ? App.formatMemberName(mem) : id;
      }));
    }
    if (!App.Flt.isAll(options.reason)) parts.push('Razão: ' + App.Flt.label(options.reason));
    parts.push(options.includePending ? 'Inclui pedidos pendentes' : 'Apenas ausências aprovadas');
    return parts.join('  |  ');
  }

  // 1. PDF ANUAL
  function exportAnnualPDF(year, options) {
    var doc = createDoc('landscape');
    var startIso = year + '-01-01';
    var endIso = year + '-12-31';
    var analytics = App.Store.computeAnalytics(startIso, endIso, {
      includePending: options.includePending,
      filters: Object.assign({}, options.filters, { reason: options.reason })
    });
    var customHolidays = App.Store.getState().settings.customHolidays || [];

    var y = 29;
    if (want('resumo')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Resumo Executivo de ' + year);

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Indicador', 'Valor', 'Detalhe']],
      body: [
        ['Membros no Âmbito', String(analytics.membersCount), 'Elementos ativos no período'],
        ['Dias Úteis do Ano', String(analytics.workingDaysCount), 'Excluindo fins-de-semana e feriados PT'],
        ['Taxa Média de Presença', analytics.avgPresenceRate + '%', 'Considerando períodos de permanência'],
        ['Total Dias Úteis de Ausência', D.formatNumberPT(analytics.totalWorkingAbsences), analytics.matchingRecordsCount + ' registos (' + D.formatNumberPT(analytics.totalCalendarAbsences) + ' dias calendário)'],
        ['Dias Úteis com Alerta Cobertura', String(analytics.alertDaysList.length), analytics.alertDaysList.length > 0 ? 'Abaixo dos mínimos configurados' : 'Sem quebras de cobertura']
      ],
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 65 }, 1: { halign: 'right', fontStyle: 'bold', cellWidth: 32 } }
    }));
    }

    if (want('mensal')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Evolução Mensal por Razão (Dias Úteis)');

    var reasons = App.CONFIG.ABSENCE_REASONS;
    var monthRows = analytics.monthlySeries.map(function (ms) {
      var mIdx = Number(ms.month.slice(5, 7)) - 1;
      return [D.MONTH_NAMES[mIdx]].concat(reasons.map(function (r) {
        return D.formatNumberPT(ms.reasons[r.id] || 0);
      })).concat([D.formatNumberPT(ms.workingDays)]);
    });

    var totRow = ['TOTAL ANUAL'].concat(reasons.map(function (r) {
      var found = analytics.byReason.find(function (b) { return b.reason === r.id; });
      return D.formatNumberPT(found ? found.workingDays : 0);
    })).concat([D.formatNumberPT(analytics.totalWorkingAbsences)]);

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Mês'].concat(reasons.map(function (r) { return r.label; })).concat(['Total'])],
      body: monthRows.concat([totRow]),
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'right', fontSize: 7 }),
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      didParseCell: function (data) {
        if (data.section === 'body' && data.row.index === monthRows.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        }
      }
    }));
    }

    // Página 2: Mapa Anual por Pessoa x 12 Meses
    if (want('pessoas')) {
    y = drawSectionHeading(doc, sectionY(doc, true), 'Mapa Anual por Pessoa (Dias Úteis Ausentes por Mês e Saldo de Férias)');

    var members = App.Store.filterMembers(options.filters, { start: startIso, end: endIso });
    var absences = App.Store.getState().absences.filter(function (a) {
      if (a.status === 'rejeitada') return false;
      if (a.status === 'pendente' && !options.includePending) return false;
      if (!App.Flt.match(options.reason, a.reason)) return false;
      return a.endDate >= startIso && a.startDate <= endIso;
    });

    var personRows = members.map(function (m) {
      var mCounts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      var mTotal = 0;
      absences.forEach(function (a) {
        if (a.memberId !== m.id) return;
        var factor = (a.period === 'morning' || a.period === 'afternoon') ? 0.5 : 1;
        var cs = a.startDate < startIso ? startIso : a.startDate;
        var ce = a.endDate > endIso ? endIso : a.endDate;
        D.eachDayBetween(cs, ce).forEach(function (dayIso) {
          if (D.isWorkingDay(dayIso, customHolidays)) {
            var mi = Number(dayIso.slice(5, 7)) - 1;
            mCounts[mi] += factor;
            mTotal += factor;
          }
        });
      });
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      return [
        safePdfText(App.formatMemberName(m)),
        safePdfText(m.sector),
        safePdfText(App.getCategoryMeta(m.category).short)
      ].concat(mCounts.map(function (v) { return v > 0 ? D.formatNumberPT(v) : '-'; }))
        .concat([D.formatNumberPT(mTotal), D.formatNumberPT(vac.usedDays) + '/' + D.formatNumberPT(vac.quota) + (vac.excessDays > 0 ? ' (!)' : '')]);
    });

    var colSt = { 0: { halign: 'left', cellWidth: 46, fontStyle: 'bold' }, 1: { halign: 'center', cellWidth: 16 }, 2: { halign: 'center', cellWidth: 13 } };
    for (var ci = 3; ci <= 16; ci++) colSt[ci] = { halign: 'right' };

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Pessoa', 'Sector', 'Cat.'].concat(D.MONTH_SHORT).concat(['Total', 'Férias'])],
      body: personRows,
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 6.8, cellPadding: 1.6 }),
      columnStyles: colSt
    }));
    }

    // Feriados PT do Ano
    if (want('feriados')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Feriados de Portugal (' + year + ')');
    var holidays = D.getAllHolidaysForYear(year, customHolidays);
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Data', 'Dia da Semana', 'Feriado', 'Tipo']],
      body: holidays.map(function (h) {
        return [D.formatDatePT(h.date), D.WEEKDAYS_MON_FULL[D.weekdayMon0(h.date)], safePdfText(h.name), h.type === 'nacional' ? 'Nacional PT' : 'Municipal / Local'];
      }),
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 7.5 })
    }));
    }

    stampHeaderAndFooter(doc, 'Relatório Anual de Ausências - ' + year, 'Planificação de Equipa', formatFiltersSummary(options));
    doc.save('calendario_anual_' + year + '.pdf');
  }

  // 2. PDF MENSAL (Grelha Mensal Desenhada + Detalhe Tabular)
  function exportMonthlyPDF(year, monthIndex0, options) {
    var doc = createDoc('landscape');
    var pageW = doc.internal.pageSize.getWidth();
    var monthLabel = D.MONTH_NAMES[monthIndex0] + ' ' + year;

    var firstIso = year + '-' + D.pad2(monthIndex0 + 1) + '-01';
    var lastIso = year + '-' + D.pad2(monthIndex0 + 1) + '-' + D.pad2(D.daysInMonth(year, monthIndex0));
    var gridStart = D.startOfWeekISO(firstIso);
    var gridEnd = D.endOfWeekISO(lastIso);
    var allDays = D.eachDayBetween(gridStart, gridEnd);
    var weeksCount = Math.ceil(allDays.length / 7);

    var left = 12;
    var top = 27;
    var gridW = pageW - 24;
    var colW = gridW / 7;
    var headH = 6.5;
    var availH = doc.internal.pageSize.getHeight() - top - 16 - headH;
    var rowH = Math.min(28, availH / weeksCount);

    // Cabeçalho Seg..Dom
    for (var w = 0; w < 7; w++) {
      var hx = left + w * colW;
      doc.setFillColor(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2]);
      doc.rect(hx, top, colW, headH, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(safePdfText(D.WEEKDAYS_MON_FULL[w]), hx + colW / 2, top + 4.5, { align: 'center' });
    }

    var monthAbsencesMap = {};
    allDays.forEach(function (iso, idx) {
      var r = Math.floor(idx / 7);
      var c = idx % 7;
      var x = left + c * colW;
      var y = top + headH + r * rowH;

      var isCurr = Number(iso.slice(5, 7)) - 1 === monthIndex0;
      var snap = App.Store.getDaySnapshot(iso, {
        includePending: options.includePending,
        reason: options.reason,
        filters: options.filters
      });
      var filteredMembers = App.Store.filterMembers(options.filters, iso);
      var fMap = {};
      filteredMembers.forEach(function (m) { fMap[m.id] = m; });
      var dayAbs = App.Store.getAbsencesOnDay(iso, {
        includePending: options.includePending,
        reason: options.reason
      }).filter(function (a) { return !!fMap[a.memberId]; });

      if (isCurr) {
        dayAbs.forEach(function (a) { monthAbsencesMap[a.id] = a; });
      }

      if (snap.holiday) doc.setFillColor(254, 243, 199);
      else if (snap.isWeekend || !isCurr) doc.setFillColor(248, 250, 252);
      else doc.setFillColor(255, 255, 255);

      doc.setDrawColor(BORDER_GRAY[0], BORDER_GRAY[1], BORDER_GRAY[2]);
      doc.rect(x, y, colW, rowH, 'FD');

      // Número do dia e rácio de presenças
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(isCurr ? 15 : 148, isCurr ? 23 : 163, isCurr ? 42 : 184);
      doc.text(String(Number(iso.slice(8, 10))), x + 2, y + 4.2);

      if (snap.totals.total > 0) {
        var hasAlert = snap.coverageAlerts.length > 0;
        doc.setFont('helvetica', hasAlert ? 'bold' : 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(hasAlert ? 185 : 6, hasAlert ? 28 : 95, hasAlert ? 28 : 70);
        doc.text(D.formatNumberPT(snap.totals.presentFTE) + '/' + snap.totals.total + (hasAlert ? ' (!)' : ''), x + colW - 2, y + 4.2, { align: 'right' });
      }

      var lineY = y + 7.8;
      if (snap.holiday) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.setTextColor(146, 64, 14);
        doc.text(safePdfText('[Feriado] ' + snap.holiday.name).slice(0, 26), x + 2, lineY);
        lineY += 3.3;
      }

      var maxLines = Math.floor((y + rowH - lineY - 1.5) / 3.3);
      var visible = dayAbs.slice(0, Math.max(0, maxLines));
      visible.forEach(function (ab) {
        var mem = fMap[ab.memberId];
        var rMeta = App.getReasonMeta(ab.reason);
        var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
        var rgb = hexToRgb(rMeta.color);
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.rect(x + 1.5, lineY - 2.3, 1.3, 2.6, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(30, 41, 59);
        var txt = App.formatMemberName(mem) + ' - ' + rMeta.label.slice(0, 8) + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' (P)' : '') + App.overMark(ab, iso, ' (!)');
        doc.text(safePdfText(txt).slice(0, 28), x + 3.5, lineY);
        lineY += 3.3;
      });
      if (dayAbs.length > visible.length) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(5.8);
        doc.setTextColor(2, 132, 199);
        doc.text('+ ' + (dayAbs.length - visible.length) + ' mais (ver tabela)', x + 2, lineY);
      }
    });

    // Página 2: Detalhe tabular completo das ausências do mês
    var monthAbsList = Object.keys(monthAbsencesMap).map(function (k) { return monthAbsencesMap[k]; })
      .sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });

    var keepGrid = want('grelha');
    if (monthAbsList.length > 0 && (want('detalhe') || !keepGrid)) {
      doc.addPage();
      var ty = drawSectionHeading(doc, 29, 'Detalhe Completo das Ausências - ' + monthLabel);
      var customHolidays = App.Store.getState().settings.customHolidays || [];
      var rows = monthAbsList.map(function (a) {
        var m = App.Store.getMemberById(a.memberId);
        var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
        var sMeta = App.absenceStatus(a);
        var calc = D.calculateAbsenceDays(a, customHolidays);
        return [
          D.formatDatePT(a.startDate),
          D.formatDatePT(a.endDate),
          safePdfText(m ? App.formatMemberName(m) : ''),
          safePdfText(m ? m.sector : ''),
          safePdfText(m ? m.category : ''),
          safePdfText(a.reason),
          safePdfText(pMeta.label),
          D.formatNumberPT(calc.workingDays),
          safePdfText(sMeta.label + App.overMark(a, null, ' (excede o saldo)')),
          safePdfText(a.notes || '-')
        ];
      });
      doc.autoTable(Object.assign(baseTableOptions(ty), {
        head: [['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', 'Razão', 'Período', 'Dias Úteis', 'Estado', 'Observações']],
        body: rows,
        columnStyles: { 7: { halign: 'right', fontStyle: 'bold' } }
      }));
      // Sem a grelha: retira a primeira página (fica apenas o detalhe).
      if (!keepGrid && doc.getNumberOfPages() > 1) doc.deletePage(1);
    }

    stampHeaderAndFooter(doc, 'Calendário Mensal - ' + monthLabel, 'Vista de Grelha e Detalhe de Ausências', formatFiltersSummary(options));
    doc.save('calendario_mensal_' + year + '_' + D.pad2(monthIndex0 + 1) + '.pdf');
  }

  // 3. PDF MENSAL (RESUMO ANÓNIMO)
  // Tabela de uma matriz agregada (modelo de App.Matrix): mensal (colunas = dias) ou anual (colunas = meses).
  function drawAggModelTable(doc, model, startY) {
    var cols = model.columns;
    var nCols = cols.length;
    var isYear = model.period === 'year';
    var head = [(model.levelsLabel + ' / Indicador')].concat(cols.map(function (col) {
      return col.label + '\n' + (isYear ? (col.sub || '') : col.sub);
    })).concat([isYear ? 'Média anual' : 'Méd. d.ú.']);
    // Um bloco por secção (Presentes, Ausentes, Efetivo, % Presença), cada um a começar numa página nova.
    // A linha de dias com alerta (matriz anual) fica junto da % Presença.
    var groups = [];
    var namesAt = model.withNames ? App.Matrix.namesRowIndexes(model) : [];
    model.rows.forEach(function (row, rowI) {
      if (row.type === 'section') {
        if (row.block !== 'L' || !groups.length) groups.push({ body: [], meta: [] });
        var gS = groups[groups.length - 1];
        gS.body.push([{ content: safePdfText(row.label.toUpperCase()), colSpan: nCols + 2 }]);
        gS.meta.push({ type: 'section' });
        return;
      }
      var g = groups[groups.length - 1];
      var label = row.type === 'node'
        ? App.Matrix.indentLabel(row) + (row.collapsible && row.collapsed ? ' (+)' : '')
        : row.label;
      g.body.push([safePdfText(label)].concat(row.cells.map(function (c) {
        return safePdfText(c.text) + (c.alert === 'red' && !isYear ? '!' : '');
      })).concat([safePdfText(row.avg.text)]));
      g.meta.push({ type: row.type, depth: row.depth || 0, cells: row.cells });
      if (namesAt.indexOf(rowI) >= 0) {
        var perMonth = App.Matrix.namesByColumn(model, rowI);
        if (perMonth.some(function (l) { return l.length; })) {
          g.body.push([safePdfText(App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: App.Matrix.namesRowLabel(model, false) }))]
            .concat(perMonth.map(function (l) { return safePdfText(l.join('\n')); })).concat(['']));
          g.meta.push({ type: 'names-cols' });
        }
      } else if (namesAt.indexOf(rowI) >= 0) {
        var txt = App.Matrix.peopleText(model, rowI);
        if (txt) {
          g.body.push([{ content: safePdfText(App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: 'Pessoas: ' + txt })), colSpan: nCols + 2 }]);
          g.meta.push({ type: 'names' });
        }
      }
    });

    var colStyles = { 0: { halign: 'left', minCellWidth: isYear ? 60 : 46, cellPadding: { top: 1.0, right: 1.0, bottom: 1.0, left: 1.0 } } };
    for (var d = 1; d <= nCols; d++) colStyles[d] = { halign: 'center', cellWidth: isYear ? 15 : 6.9 };
    colStyles[nCols + 1] = { halign: 'right', cellWidth: isYear ? 20 : 11, fontStyle: 'bold' };
    var fs = isYear ? 7 : 5.5;

    groups.forEach(function (grp, gi) {
    if (gi > 0) doc.addPage();
    var rowMeta = grp.meta;
    doc.autoTable(Object.assign(baseTableOptions(gi > 0 ? 28 : startY), {
      margin: { top: 28, right: 8, bottom: 14, left: 8 },
      head: [head],
      body: grp.body,
      styles: {
        font: 'helvetica',
        fontSize: fs,
        cellPadding: { top: 1.0, right: 0.35, bottom: 1.0, left: 0.35 },
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.15
      },
      headStyles: { fillColor: SLATE_DARK, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', fontSize: fs },
      alternateRowStyles: {},
      columnStyles: colStyles,
      didParseCell: function (data) {
        var col = cols[data.column.index - 1];
        if (data.section === 'head') {
          if (col && col.holiday) data.cell.styles.fillColor = [180, 83, 9];
          else if (col && col.weekend) data.cell.styles.fillColor = [71, 85, 105];
          else if (col && (col.status === 'future' || col.status === 'current')) data.cell.styles.fillColor = [100, 116, 139];
          return;
        }
        var rm = rowMeta[data.row.index];
        if (rm.type === 'names-cols') {
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.textColor = [71, 85, 105];
          data.cell.styles.fontSize = isYear ? 5.2 : 4.2;
          if (data.column.index > 0) { data.cell.styles.cellPadding = { top: 0.6, right: 0.2, bottom: 0.6, left: 0.2 }; }
          data.cell.styles.valign = 'top';
          if (data.column.index > 0) data.cell.styles.halign = 'left';
          return;
        }
        if (rm.type === 'names') {
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.textColor = [71, 85, 105];
          data.cell.styles.halign = 'left';
          data.cell.styles.fontSize = isYear ? 6.5 : 5.5;
          return;
        }
        if (rm.type === 'section') {
          data.cell.styles.fillColor = [226, 232, 240];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [30, 41, 59];
          return;
        }
        if (rm.type === 'total') {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.fontStyle = 'bold';
        } else if (rm.type === 'node' && rm.depth === 0) {
          data.cell.styles.fontStyle = 'bold';
        }
        if (col) {
          if (col.holiday) data.cell.styles.fillColor = [254, 243, 199];
          else if (col.weekend) data.cell.styles.fillColor = [241, 245, 249];
          else if (col.status === 'future' || col.status === 'current') { data.cell.styles.fontStyle = 'italic'; data.cell.styles.textColor = [71, 85, 105]; }
          var cell = rm.cells && rm.cells[data.column.index - 1];
          if (cell && cell.alert === 'red') {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [153, 27, 27];
            data.cell.styles.fontStyle = 'bold';
          } else if (cell && cell.alert === 'amber') {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.textColor = [146, 64, 14];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    }));
    });
  }

  function exportMonthlySummaryPDF(summaryData, options) {
    var doc = createDoc('landscape');
    var monthLabel = D.MONTH_NAMES[summaryData.month] + ' ' + summaryData.year;
    var numDays = summaryData.days.length;
    var aggModel = (options && options.aggModel) || App.Matrix.buildMonthlyAggregated(summaryData, {});

    var wantAgg = want('agregada');
    if (wantAgg) drawAggModelTable(doc, aggModel, 28);

    // Alertas detalhados e feriados do mês abaixo da tabela
    var alertRows = [];
    var holRows = [];
    summaryData.snapshots.forEach(function (sn, idx) {
      var iso = summaryData.days[idx];
      if (sn.holiday) {
        holRows.push([D.formatDatePT(iso), safePdfText(sn.holiday.name), sn.holiday.type === 'nacional' ? 'Nacional PT' : 'Municipal']);
      }
      sn.coverageAlerts.forEach(function (al) {
        alertRows.push([
          D.formatDatePT(iso),
          safePdfText(al.sector),
          safePdfText(al.category === 'TOTAL' ? 'Total do Sector' : al.category),
          D.formatNumberPT(al.actualPresent),
          String(al.minPresent)
        ]);
      });
    });

    var y;
    if (wantAgg) {
      y = doc.lastAutoTable.finalY + 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
      doc.text(safePdfText('Agregação: ' + aggModel.levelsLabel + '  |  (!) Vermelho = alerta de cobertura mínima na linha da regra | Âmbar = alerta num subgrupo | (+) = grupo recolhido | Média: ' + aggModel.workingDays + ' dias úteis | F = Feriado PT'), 12, y);
    }

    if (alertRows.length > 0 && want('alertas')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Alertas de Cobertura Mínima no Mês (' + alertRows.length + ')');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Dia', 'Sector', 'Categoria / Regra', 'Presentes (FTE)', 'Mínimo Exigido']],
        body: alertRows,
        columnStyles: { 3: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] }, 4: { halign: 'right' } }
      }));
    }

    if (holRows.length > 0 && want('feriados')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Feriados neste Mês');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Data', 'Feriado', 'Tipo']],
        body: holRows
      }));
    }

    // Página seguinte: Matriz Mensal por Pessoa (com sub-agrupamento hierárquico)
    var mpOpts = options || {};
    var mpMembers = App.Store.filterMembers(mpOpts.filters, { start: summaryData.days[0], end: summaryData.days[numDays - 1] });
    var mpModel = mpOpts.nominalModel || App.Matrix.buildNominal({
      members: mpMembers,
      levels: mpOpts.levels,
      collapsed: mpOpts.collapsed,
      sectorOf: function (m) { return App.Store.getMemberMainSector(m, summaryData.days[0], summaryData.days[numDays - 1], mpOpts.filters); }
    });
    if (mpModel.rows.length > 0 && want('nominal')) {
      var absByMemberDay = {};
      summaryData.days.forEach(function (iso) {
        var dayAbs = App.Store.getAbsencesOnDay(iso, {
          includePending: !!mpOpts.includePending,
          reason: mpOpts.reason || 'ALL'
        });
        dayAbs.forEach(function (ab) {
          var key = ab.memberId + '|' + iso;
          if (!absByMemberDay[key]) absByMemberDay[key] = [];
          absByMemberDay[key].push(ab);
        });
      });

      var mpHead = ['Pessoa (Sector / Cat.)'].concat(summaryData.days.map(function (iso, idx) {
        var snap = summaryData.snapshots[idx];
        var wd = D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)].slice(0, 1);
        return String(idx + 1) + '\n' + (snap.holiday ? 'F' : wd);
      }));

      var mpBody = [];
      var mpRowMeta = [];
      var mpCellMeta = [];

      mpModel.rows.forEach(function (row) {
        if (row.type === 'group') {
          mpBody.push([{ content: safePdfText(App.Matrix.indentLabel(row) + ' (' + row.count + ')' + (row.collapsed ? ' (+)' : '')), colSpan: numDays + 1 }]);
          mpRowMeta.push({ type: row.depth === 0 ? 'group' : 'subgroup' });
          mpCellMeta.push([]);
          return;
        }
        var m = row.member;
        var rowLabel = safePdfText(App.formatMemberName(m) + '\n' + row.sector + ' - ' + App.getCategoryMeta(m.category).short);
        var rowCells = [rowLabel];
        var rowMetaCells = [null];
        summaryData.days.forEach(function (iso) {
          if (!App.Store.isMemberActiveOnDate(m, iso)) {
            rowCells.push('-');
            rowMetaCells.push({ outside: true });
            return;
          }
          var mAbs = absByMemberDay[m.id + '|' + iso] || [];
          if (mAbs.length > 0) {
            var ab = mAbs[0];
            var rMeta = App.getReasonMeta(ab.reason);
            var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
            var txt = (ab.status === 'pendente' ? '(P)' : (pMeta.short || rMeta.label.slice(0, 1).toUpperCase())) + App.overMark(ab, iso, '!');
            rowCells.push(safePdfText(txt));
            rowMetaCells.push({ bgRgb: hexToRgb(rMeta.bg), textRgb: hexToRgb(rMeta.text) });
          } else {
            rowCells.push('');
            rowMetaCells.push(null);
          }
        });
        mpBody.push(rowCells);
        mpRowMeta.push({ type: 'member' });
        mpCellMeta.push(rowMetaCells);
      });

      var mpColStyles = { 0: { halign: 'left', minCellWidth: 42, fontStyle: 'bold', cellPadding: { top: 0.9, right: 1.0, bottom: 0.9, left: 1.0 } } };
      for (var md = 1; md <= numDays; md++) mpColStyles[md] = { halign: 'center', cellWidth: 7.4 };

      var mpTitleY = drawSectionHeading(doc, sectionY(doc, true), safePdfText('Matriz Mensal Nominal (' + mpModel.levelsLabel.replace(/ › /g, ' > ') + ')'));
      doc.autoTable(Object.assign(baseTableOptions(mpTitleY), {
        margin: { top: 28, right: 8, bottom: 14, left: 8 },
        head: [mpHead],
        body: mpBody,
        styles: {
          font: 'helvetica',
          fontSize: 5.5,
          cellPadding: { top: 0.9, right: 0.35, bottom: 0.9, left: 0.35 },
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.15
        },
        headStyles: {
          fillColor: SLATE_DARK,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 5.5
        },
        columnStyles: mpColStyles,
        didParseCell: function (data) {
          if (data.section === 'head' && data.column.index >= 1 && data.column.index <= numDays) {
            var snH = summaryData.snapshots[data.column.index - 1];
            if (snH.holiday) data.cell.styles.fillColor = [180, 83, 9];
            else if (snH.isWeekend) data.cell.styles.fillColor = [71, 85, 105];
          }
          if (data.section !== 'body') return;
          var rm = mpRowMeta[data.row.index];
          if (rm.type === 'group') {
            data.cell.styles.fillColor = [226, 232, 240];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [30, 41, 59];
            return;
          }
          if (rm.type === 'subgroup') {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [51, 65, 85];
            return;
          }
          if (data.column.index >= 1 && data.column.index <= numDays) {
            var cm = (mpCellMeta[data.row.index] && mpCellMeta[data.row.index][data.column.index]) || null;
            var snM = summaryData.snapshots[data.column.index - 1];
            if (cm && cm.outside) {
              data.cell.styles.fillColor = [241, 245, 249];
              data.cell.styles.textColor = [148, 163, 184];
            } else if (cm && cm.bgRgb) {
              data.cell.styles.fillColor = cm.bgRgb;
              data.cell.styles.textColor = cm.textRgb;
              data.cell.styles.fontStyle = 'bold';
            } else if (snM.holiday) {
              data.cell.styles.fillColor = [254, 243, 199];
            } else if (snM.isWeekend) {
              data.cell.styles.fillColor = [248, 250, 252];
            }
          }
        }
      }));
    }

    var onlyNominal = !wantAgg && want('nominal');
    var onlyAgg = wantAgg && !want('nominal');
    if (!doc.__drawn) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text('Sem conteúdo para as opções escolhidas.', 12, 34);
    }
    if (wantAgg) drawInitialsLegend(doc, aggModel);
    stampHeaderAndFooter(
      doc,
      (onlyNominal ? 'Matriz Mensal Nominal - ' : onlyAgg ? 'Matriz Mensal Agregada - ' : 'Resumo Mensal - ') + monthLabel,
      onlyNominal ? 'Ausências por pessoa e por dia' : onlyAgg ? safePdfText('Presentes e ausentes por ' + aggModel.levelsLabel.replace(/ › /g, ' > ') + ' (FTE), ' + (aggModel.withNames ? 'com nomes' : 'sem nomes')) : 'Matriz Mensal Agregada (FTE) e Matriz Mensal Nominal',
      formatFiltersSummary(options)
    );
    doc.save((onlyNominal ? 'matriz_nominal_' : onlyAgg ? 'matriz_agregada_' : 'resumo_mensal_') + summaryData.year + '_' + D.pad2(summaryData.month + 1) + '.pdf');
  }

  // PDF da Matriz Anual Agregada (12 meses; média dos dias úteis de cada mês).
  // Legenda das iniciais (exportações com nomes), numa página própria no fim.
  function drawInitialsLegend(doc, model) {
    var legend = model && model.withNames ? App.Matrix.initialsLegend(model) : [];
    if (!legend.length) return;
    doc.addPage();
    var per = Math.ceil(legend.length / 3);
    var body = [];
    for (var li = 0; li < per; li++) {
      var r = [];
      for (var c = 0; c < 3; c++) {
        var e = legend[c * per + li];
        r.push(e ? e.initials : '', e ? safePdfText(e.name) : '');
      }
      body.push(r);
    }
    doc.autoTable(Object.assign(baseTableOptions(28), {
      margin: { top: 28, right: 12, bottom: 14, left: 12 },
      head: [['Iniciais', 'Nome', 'Iniciais', 'Nome', 'Iniciais', 'Nome']],
      body: body,
      styles: { font: 'helvetica', fontSize: 7, cellPadding: 1 },
      headStyles: { fillColor: SLATE_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 16 }, 2: { fontStyle: 'bold', cellWidth: 16 }, 4: { fontStyle: 'bold', cellWidth: 16 } }
    }));
    doc.setFontSize(7.5);
    doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
    doc.text(safePdfText(model.period === 'year'
      ? 'Legenda das iniciais. Por baixo de cada linha, em cada mês, aparecem as pessoas presentes (ou ausentes) mais de ' + App.Matrix.MONTH_NAMES_MIN_DAYS + ' dias úteis nesse mês.'
      : 'Legenda das iniciais. Por baixo de cada linha, em cada dia, aparecem as pessoas presentes (ou ausentes) nesse dia; ½ = meio-dia.'),
      12, doc.lastAutoTable.finalY + 6, { maxWidth: doc.internal.pageSize.getWidth() - 24 });
  }

  function exportAnnualAggregatedPDF(model, options) {
    var doc = createDoc('landscape');
    drawAggModelTable(doc, model, 28);
    var y = doc.lastAutoTable.finalY + 6;
    var pageH = doc.internal.pageSize.getHeight();
    if (y > pageH - 20) { doc.addPage(); y = 32; }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
    doc.text(safePdfText('Cada mês: média dos dias úteis (sem fins-de-semana nem feriados). Média anual: média dos ' + model.workingDays + ' dias úteis do ano. Meses em itálico ("previsão"/"em curso"): calculados com as ausências já registadas. (+) = grupo recolhido.'), 12, y, { maxWidth: doc.internal.pageSize.getWidth() - 24 });
    drawInitialsLegend(doc, model);
    stampHeaderAndFooter(
      doc,
      'Matriz Anual Agregada - ' + model.year,
      safePdfText('Média mensal de presentes e ausentes por ' + model.levelsLabel.replace(/ › /g, ' > ') + ' (FTE), ' + (model.withNames ? 'com nomes' : 'sem nomes')),
      formatFiltersSummary(options)
    );
    doc.save('matriz_anual_agregada_' + model.year + '.pdf');
  }

  // 4. PDF SEMANAL
  function exportWeeklyPDF(weekStartIso, groupBy, options) {
    var doc = createDoc('landscape');
    var weekEndIso = D.addDaysISO(weekStartIso, 6);
    var weekDays = D.eachDayBetween(weekStartIso, weekEndIso);
    var members = App.Store.filterMembers(options.filters, { start: weekStartIso, end: weekEndIso });

    var snapshots = weekDays.map(function (dayIso) {
      return App.Store.getDaySnapshot(dayIso, {
        includePending: options.includePending,
        reason: options.reason,
        filters: options.filters
      });
    });

    var head = ['Pessoa (Sector / Cat.)'].concat(weekDays.map(function (dayIso, idx) {
      var sn = snapshots[idx];
      return D.WEEKDAYS_MON_SHORT[idx] + ' ' + dayIso.slice(8, 10) + '/' + dayIso.slice(5, 7) + (sn.holiday ? '\n[Feriado]' : '');
    }));

    var hierarchy = getGroupHierarchy(groupBy);

    var body = [];
    var rowMeta = [];

    var wkSecOf = function (m) { return App.Store.getMemberMainSector(m, weekStartIso, weekEndIso, options.filters); };
    var wkCollapsed = options.collapsed || null;
    var wkGroupBy = groupBy === 'category' ? 'category' : 'sector';
    if (want('matriz')) hierarchy.topDefs.forEach(function (top) {
      var topMembers = members.filter(function (m) {
        return hierarchy.isBySector ? wkSecOf(m) === top.id : m.category === top.id;
      });
      if (!topMembers.length) return;
      body.push([{ content: safePdfText(top.label + ' (' + topMembers.length + ')'), colSpan: 8 }]);
      rowMeta.push({ type: 'group' });
      if (wkCollapsed && wkCollapsed[wkGroupBy + ':top:' + top.id]) return;

      hierarchy.subDefs.forEach(function (sub) {
        var subMembers = topMembers.filter(function (m) {
          return hierarchy.isBySector ? m.category === sub.id : wkSecOf(m) === sub.id;
        });
        if (!subMembers.length) return;
        body.push([{ content: safePdfText('  ' + sub.label + ' (' + subMembers.length + ')'), colSpan: 8 }]);
        rowMeta.push({ type: 'subgroup' });
        if (wkCollapsed && wkCollapsed[wkGroupBy + ':sub:' + top.id + '|' + sub.id]) return;

        subMembers.forEach(function (m) {
          var row = [safePdfText(App.formatMemberName(m) + '\n' + m.sector + ' - ' + App.getCategoryMeta(m.category).short)];
          weekDays.forEach(function (dayIso, dIdx) {
            var sn = snapshots[dIdx];
            if (!App.Store.isMemberActiveOnDate(m, dayIso)) {
              row.push('Fora');
              return;
            }
            var mAbs = App.Store.getAbsencesOnDay(dayIso, {
              includePending: options.includePending,
              reason: options.reason
            }).filter(function (a) { return a.memberId === m.id; });

            if (mAbs.length > 0) {
              row.push(safePdfText(mAbs.map(function (ab) {
                var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
                return ab.reason + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' (P)' : '') + App.overMark(ab, dayIso, ' (!)');
              }).join('\n')));
            } else {
              row.push(sn.isWorkingDay ? 'Presente' : '-');
            }
          });
          body.push(row);
          rowMeta.push({ type: 'member' });
        });
      });
    });

    // Rodapé de resumo por categoria
    if (want('resumo')) {
    body.push([{ content: 'RESUMO DIÁRIO: PRESENTES / EFETIVO POR CATEGORIA (FTE)', colSpan: 8 }]);
    rowMeta.push({ type: 'group' });

    App.CONFIG.CATEGORIES.forEach(function (cat) {
      body.push([safePdfText(cat.label)].concat(snapshots.map(function (sn) {
        var b = sn.categoryTotals[cat.id];
        var al = sn.coverageAlerts.some(function (x) { return x.category === cat.id; });
        return D.formatNumberPT(b.presentFTE) + ' / ' + b.total + (al ? ' (!)' : '');
      })));
      rowMeta.push({ type: 'footer_cat', catId: cat.id });
    });

    body.push(['Total Presentes (FTE)'].concat(snapshots.map(function (sn) {
      return D.formatNumberPT(sn.totals.presentFTE) + ' / ' + sn.totals.total + (sn.coverageAlerts.length ? ' (!)' : '');
    })));
    rowMeta.push({ type: 'footer_tot' });
    }
    if (!body.length) {
      body.push([{ content: 'Sem conteúdo para as opções escolhidas.', colSpan: 8 }]);
      rowMeta.push({ type: 'group' });
    }

    var colStyles = { 0: { halign: 'left', cellWidth: 48, fontStyle: 'bold' } };
    for (var i = 1; i <= 7; i++) colStyles[i] = { halign: 'center' };

    doc.autoTable(Object.assign(baseTableOptions(28), {
      head: [head],
      body: body,
      columnStyles: colStyles,
      headStyles: { fillColor: SLATE_DARK, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
      didParseCell: function (data) {
        if (data.section !== 'body') return;
        var rm = rowMeta[data.row.index];
        if (rm.type === 'group') {
          data.cell.styles.fillColor = [226, 232, 240];
          data.cell.styles.fontStyle = 'bold';
          return;
        }
        if (rm.type === 'subgroup') {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [51, 65, 85];
          return;
        }
        if (rm.type === 'footer_tot') {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index >= 1) {
          var sn = snapshots[data.column.index - 1];
          var txt = String(data.cell.text || '');
          if (txt === 'Fora') {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.textColor = [148, 163, 184];
          } else if (txt === 'Presente') {
            data.cell.styles.fillColor = [240, 253, 244];
            data.cell.styles.textColor = [22, 101, 52];
          } else if (sn.holiday) {
            data.cell.styles.fillColor = [254, 243, 199];
          } else if (sn.isWeekend && txt === '-') {
            data.cell.styles.fillColor = [248, 250, 252];
          }
          if (txt.indexOf('(!)') >= 0) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [153, 27, 27];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    }));

    stampHeaderAndFooter(
      doc,
      'Escala Semanal: ' + D.formatDatePT(weekStartIso) + ' a ' + D.formatDatePT(weekEndIso),
      'Agrupamento por ' + (groupBy === 'category' ? 'Categoria' : 'Sector'),
      formatFiltersSummary(options)
    );
    doc.save('calendario_semanal_' + weekStartIso + '.pdf');
  }

  // 5. PDF DIÁRIO
  function exportDailyPDF(isoDate, options) {
    var doc = createDoc('portrait');
    var snap = App.Store.getDaySnapshot(isoDate, {
      includePending: options.includePending,
      reason: options.reason,
      filters: options.filters
    });

    var y = 29;
    if (snap.holiday) {
      doc.setFillColor(254, 243, 199);
      doc.rect(12, y - 3, doc.internal.pageSize.getWidth() - 24, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(146, 64, 14);
      doc.text(safePdfText('Feriado: ' + snap.holiday.name + ' (' + snap.holiday.type + ')'), 15, y + 2);
      y += 10;
    } else if (snap.isWeekend) {
      doc.setFillColor(239, 246, 255);
      doc.rect(12, y - 3, doc.internal.pageSize.getWidth() - 24, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 64, 175);
      doc.text('Fim-de-semana (sem alertas de cobertura mínima para dias não úteis)', 15, y + 2);
      y += 10;
    }

    function nextY() { return doc.__drawn ? doc.lastAutoTable.finalY + 7 : y; }

    if (snap.coverageAlerts.length > 0 && want('alertas')) {
      y = drawSectionHeading(doc, nextY(), 'Alertas de Cobertura Mínima (!)');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Sector', 'Regra / Categoria', 'Presentes (FTE)', 'Mínimo Exigido']],
        body: snap.coverageAlerts.map(function (al) {
          return [
            safePdfText(al.sector),
            safePdfText(al.category === 'TOTAL' ? 'Total do Sector' : al.category),
            D.formatNumberPT(al.actualPresent),
            String(al.minPresent)
          ];
        }),
        headStyles: { fillColor: [185, 28, 28], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: { 2: { halign: 'right', fontStyle: 'bold' }, 3: { halign: 'right' } }
      }));
    }

    if (want('resumo')) {
    y = drawSectionHeading(doc, nextY(), 'Resumo por Categoria');
    var catRows = App.CONFIG.CATEGORIES.map(function (cat) {
      var b = snap.categoryTotals[cat.id];
      var pct = b.total > 0 ? Math.round((b.presentFTE / b.total) * 100) + '%' : '100%';
      return [safePdfText(cat.label), D.formatNumberPT(b.presentFTE) + ' / ' + b.total, String(b.presentFull), String(b.partial), String(b.absentFull), pct];
    });
    catRows.push(['TOTAL EQUIPA', D.formatNumberPT(snap.totals.presentFTE) + ' / ' + snap.totals.total, String(snap.totals.presentFull), String(snap.totals.partial), String(snap.totals.absentFull), snap.totals.presenceRate + '%']);

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Categoria', 'Presentes (FTE) / Efetivo', 'Dia Completo', 'Parciais', 'Ausentes Comp.', '% Presença']],
      body: catRows,
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: function (data) {
        if (data.section === 'body' && data.row.index === catRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        }
      }
    }));
    }

    if (want('presentes')) {
    y = drawSectionHeading(doc, nextY(), 'Presentes no Dia (por Categoria)');
    var presRows = [];
    App.CONFIG.CATEGORIES.forEach(function (cat) {
      (snap.presentByCategory[cat.id] || []).forEach(function (it) {
        presRows.push([
          safePdfText(cat.label),
          safePdfText(App.formatMemberName(it.member)),
          safePdfText(it.member.sector),
          safePdfText(it.member.specialty || App.CONFIG.DEFAULT_SPECIALTY),
          safePdfText(it.presentTurno)
        ]);
      });
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Categoria', 'Pessoa', 'Sector', 'Especialidade', 'Disponibilidade']],
      body: presRows.length ? presRows : [['-', 'Sem elementos presentes para os filtros atuais', '-', '-', '-']]
    }));
    }

    if (want('ausentes')) {
    y = drawSectionHeading(doc, nextY(), 'Ausentes no Dia (por Categoria)');
    var absRows = [];
    App.CONFIG.CATEGORIES.forEach(function (cat) {
      (snap.absentByCategory[cat.id] || []).forEach(function (it) {
        it.absences.forEach(function (ab) {
          var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
          var sMeta = App.absenceStatus(ab);
          absRows.push([
            safePdfText(cat.label),
            safePdfText(App.formatMemberName(it.member)),
            safePdfText(it.member.sector),
            safePdfText(ab.reason),
            safePdfText(pMeta.label),
            safePdfText(sMeta.label + App.overMark(ab, null, ' (excede o saldo)')),
            safePdfText(ab.notes || '-')
          ]);
        });
      });
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Categoria', 'Pessoa', 'Sector', 'Razão', 'Período', 'Estado', 'Observações']],
      body: absRows.length ? absRows : [['-', 'Sem ausências registadas neste dia', '-', '-', '-', '-', '-']]
    }));
    }

    if (want('matriz')) {
    y = drawSectionHeading(doc, nextY(), 'Matriz Sector x Categoria (Presentes FTE / Efetivo)');
    var secHead = ['Sector'].concat(App.CONFIG.CATEGORIES.map(function (c) { return c.short; })).concat(['Total Sector']);
    var secBody = getVisibleSectors().map(function (s) {
      var r = snap.sectorMatrix[s.id];
      return [safePdfText(s.label)].concat(App.CONFIG.CATEGORIES.map(function (c) {
        var cell = r.byCategory[c.id];
        return D.formatNumberPT(cell.presentFTE) + ' / ' + cell.total;
      })).concat([D.formatNumberPT(r.presentFTE) + ' / ' + r.total]);
    });
    var secColStyles = {};
    for (var sci = 1; sci <= App.CONFIG.CATEGORIES.length; sci++) {
      secColStyles[sci] = { halign: 'right' };
    }
    secColStyles[App.CONFIG.CATEGORIES.length + 1] = { halign: 'right', fontStyle: 'bold' };
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [secHead],
      body: secBody,
      columnStyles: secColStyles
    }));
    }

    stampHeaderAndFooter(doc, 'Folha Diária de Presenças e Ausências', D.formatDateLongPT(isoDate), formatFiltersSummary(options));
    doc.save('presencas_dia_' + isoDate + '.pdf');
  }

  // 6. PDF LISTA DE AUSÊNCIAS
  // info: { title, summary, file, internships } (js/views/ausencias.js)
  function exportListPDF(records, info) {
    var doc = createDoc('landscape');
    var withNotes = want('observacoes');
    var totalDays = 0;
    var body = records.map(function (it) {
      totalDays += it.calc.workingDays;
      var pMeta = App.CONFIG.PERIODS[it.absence.period] || App.CONFIG.PERIODS.full;
      var sMeta = App.absenceStatus(it.absence);
      return [
        D.formatDatePT(it.absence.startDate),
        D.formatDatePT(it.absence.endDate),
        safePdfText(App.formatMemberName(it.member)),
        safePdfText(it.member.sector),
        safePdfText(it.member.category),
        safePdfText(info.internships ? (it.internship.title || '-') : it.absence.reason),
        safePdfText(info.internships ? (it.internship.location || '-') : pMeta.label),
        D.formatNumberPT(it.calc.workingDays),
        safePdfText(sMeta.label + App.overMark(it.absence, null, ' (excede o saldo)'))
      ].concat(withNotes ? [safePdfText(it.absence.notes || '-')] : []);
    });
    body.push(['TOTAL', records.length + ' registo(s)', '', '', '', '', '', D.formatNumberPT(totalDays), ''].concat(withNotes ? [''] : []));

    doc.autoTable(Object.assign(baseTableOptions(28), {
      head: [['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', info.internships ? 'Estágio' : 'Razão', info.internships ? 'Local' : 'Período', 'Dias Úteis', 'Estado'].concat(withNotes ? ['Observações'] : [])],
      body: body,
      columnStyles: { 7: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: function (data) {
        if (data.section === 'body' && data.row.index === body.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        }
      }
    }));

    stampHeaderAndFooter(doc, info.title, 'Registo Consolidado de Ausências', safePdfText(info.summary));
    doc.save(info.file + '_' + D.todayISO() + '.pdf');
  }

  // 7. PDF ANÁLISES (secções configuráveis no diálogo de exportação)
  function exportAnalyticsPDF(analyticsData, filtersText) {
    var doc = createDoc('landscape');
    var reasons = App.CONFIG.ABSENCE_REASONS;
    var reasonHeads = reasons.map(function (r) { return r.label.split(' ')[0]; });
    var monthNames = (App.Dates && App.Dates.MONTH_NAMES) || D.MONTH_NAMES || [];
    var nf = function (v) { return D.formatNumberPT(v || 0); };
    var pct = function (v) { return String(v === undefined || v === null ? 0 : v).replace('.', ',') + '%'; };
    var rightStyles = function (y, fs) { return Object.assign(baseTableOptions(y).styles, { halign: 'right', fontSize: fs || 7 }); };
    var y;

    if (want('indicadores')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Indicadores Gerais do Período (' + D.formatDatePT(analyticsData.startDate) + ' a ' + D.formatDatePT(analyticsData.endDate) + ')');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Taxa Presença', 'Absentismo (doença)', 'Dias Úteis Ausência', 'Dias Calendário', 'Episódios', 'Duração Média', 'Membros', 'Dias Úteis', 'Dias Alerta', 'Pendentes']],
        body: [[
          pct(analyticsData.avgPresenceRate),
          pct(analyticsData.absenteeismRate),
          nf(analyticsData.totalWorkingAbsences),
          nf(analyticsData.totalCalendarAbsences),
          String(analyticsData.episodesCount || 0),
          nf(analyticsData.avgEpisodeDays) + ' d',
          String(analyticsData.membersCount),
          String(analyticsData.workingDaysCount),
          String(analyticsData.alertDaysList.length),
          String(analyticsData.pendingCount)
        ]],
        styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
      }));
      y = doc.lastAutoTable.finalY + 4;
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text('Taxa de presença = 1 - (dias úteis de ausência / capacidade em dias úteis). Absentismo = dias úteis de Baixa/Atestado / capacidade. Episódio = um registo de ausência.', 12, y);
      doc.setTextColor(0, 0, 0);
      doc.lastAutoTable.finalY = y;
    }

    if (want('evolucao') && (analyticsData.monthlySeries || []).length) {
      y = drawSectionHeading(doc, sectionY(doc), 'Evolução Mensal');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Mês', 'Capacidade (d. úteis)', 'Ausência (d. úteis)', 'Taxa Presença'].concat(reasonHeads)],
        body: analyticsData.monthlySeries.map(function (m) {
          var parts = m.month.split('-');
          var label = (monthNames[Number(parts[1]) - 1] || parts[1]) + ' ' + parts[0];
          return [safePdfText(label), nf(m.capacityDays), nf(m.workingDays), pct(m.presenceRate)]
            .concat(reasons.map(function (r) { return nf(m.reasons[r.id]); }));
        }),
        styles: rightStyles(y),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
    }

    if (want('areas') && (analyticsData.byArea || []).length) {
      y = drawSectionHeading(doc, sectionY(doc), 'Comparação entre Áreas');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Área', 'Membros', 'Capacidade', 'Dias Ausência', 'Média/Pessoa', 'Presença', 'Absentismo', 'Dias Alerta'].concat(reasonHeads)],
        body: analyticsData.byArea.map(function (a) {
          return [safePdfText(a.name), String(a.membersCount), nf(a.capacityDays), nf(a.workingDays), nf(a.avgPerPerson), pct(a.presenceRate), pct(a.absenteeismRate), String(a.alertDays)]
            .concat(reasons.map(function (r) { return nf(a.reasons[r.id]); }));
        }),
        styles: rightStyles(y),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
    }

    if (want('sector')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Análise por Sector');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Sector', 'Membros', 'Total Dias', 'Média/Pessoa', 'Presença', 'Alertas'].concat(reasonHeads)],
        body: analyticsData.bySector.map(function (s) {
          return [safePdfText(s.sector), String(s.membersCount), nf(s.workingDays), nf(s.avgPerPerson), pct(s.presenceRate), String(s.alertDays)]
            .concat(reasons.map(function (r) { return nf(s.reasons[r.id]); }));
        }),
        styles: rightStyles(y),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
    }

    if (want('categoria')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Análise por Categoria');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Categoria', 'Membros', 'Total Dias', 'Média/Pessoa', 'Presença'].concat(reasonHeads)],
        body: analyticsData.byCategory.map(function (c) {
          return [safePdfText(c.category), String(c.membersCount), nf(c.workingDays), nf(c.avgPerPerson), pct(c.presenceRate)]
            .concat(reasons.map(function (r) { return nf(c.reasons[r.id]); }));
        }),
        styles: rightStyles(y),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
    }

    if (want('absentismo')) {
      y = drawSectionHeading(doc, sectionY(doc), 'Episódios de Ausência por Duração (dias úteis)');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Duração', 'Episódios', '% Episódios', 'Dias Úteis', '% Dias']],
        body: (analyticsData.durationBands || []).map(function (b) {
          var ec = analyticsData.episodesCount || 0;
          var tw = analyticsData.totalWorkingAbsences || 0;
          return [safePdfText(b.label), String(b.count), pct(ec ? Math.round(b.count / ec * 1000) / 10 : 0), nf(b.workingDays), pct(tw ? Math.round(b.workingDays / tw * 1000) / 10 : 0)];
        }),
        styles: rightStyles(y, 7.5),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
      y = drawSectionHeading(doc, doc.lastAutoTable.finalY + 7, 'Distribuição por Razão');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Razão', 'Registos', 'Dias Úteis', 'Dias Calendário', 'Duração Média']],
        body: analyticsData.byReason.map(function (r) {
          var meta = reasons.find(function (x) { return x.id === r.reason; });
          return [safePdfText(meta ? meta.label : r.reason), String(r.count), nf(r.workingDays), nf(r.calendarDays), nf(r.avgDuration) + ' d'];
        }),
        styles: rightStyles(y, 7.5),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
      }));
      if (analyticsData.byWeekday && analyticsData.byWeekday.length) {
        y = drawSectionHeading(doc, doc.lastAutoTable.finalY + 7, 'Ausências por Dia da Semana (dias úteis)');
        doc.autoTable(Object.assign(baseTableOptions(y), {
          head: [['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']],
          body: [analyticsData.byWeekday.map(nf)],
          styles: Object.assign(baseTableOptions(y).styles, { halign: 'center' })
        }));
      }
    }

    if (want('pessoas')) {
      y = drawSectionHeading(doc, sectionY(doc, true), 'Análise Individual e Plafond Anual de Férias');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Pessoa', 'Sector', 'Cat.', 'Total Úteis', 'Presença'].concat(reasonHeads).concat(['Férias Goz./Plaf.', 'Férias Disp.'])],
        body: analyticsData.byPerson.map(function (p) {
          var v = p.vacation;
          return [
            safePdfText(App.formatMemberName(p.member)),
            safePdfText(p.member.sector),
            safePdfText(App.getCategoryMeta(p.member.category).short),
            nf(p.workingDays),
            pct(p.presenceRate)
          ].concat(reasons.map(function (r) { return nf(p.reasons[r.id]); }))
            .concat([nf(v.usedDays) + '/' + v.quota, nf(v.remainingDays) + 'd']);
        }),
        styles: rightStyles(y, 6.7),
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 42 }, 1: { halign: 'center' }, 2: { halign: 'center' } }
      }));
    }

    if (want('cobertura') && analyticsData.alertDaysList.length > 0) {
      y = drawSectionHeading(doc, sectionY(doc), 'Dias Críticos de Cobertura Mínima');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Dia', 'Alertas Detetados']],
        body: analyticsData.alertDaysList.map(function (item) {
          var txt = item.alerts.map(function (al) {
            return al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + nf(al.actualPresent) + '/' + al.minPresent + ')';
          }).join('; ');
          return [D.formatDatePT(item.date), safePdfText(txt)];
        })
      }));
    }

    if (!doc.__drawn) {
      doc.setFontSize(10);
      doc.text('Nenhuma secção selecionada ou sem dados para as secções escolhidas.', 12, 32);
    }

    stampHeaderAndFooter(doc, 'Relatório Analítico de Presenças e Ausências', D.formatDatePT(analyticsData.startDate) + ' a ' + D.formatDatePT(analyticsData.endDate), filtersText);
    doc.save('analises_' + analyticsData.startDate + '_a_' + analyticsData.endDate + '.pdf');
  }

  // 8. PDF LISTA DA EQUIPA
  function exportTeamPDF(members, filtersSummary, year) {
    var doc = createDoc('landscape');
    var y = 29;

    // Resumo rápido por Sector e Categoria
    var secSummary = getVisibleSectors().map(function (s) {
      var cnt = members.filter(function (m) { return m.sector === s.id; }).length;
      return s.label + ': ' + cnt;
    }).join('  |  ');
    var catSummary = App.CONFIG.CATEGORIES.map(function (c) {
      var cnt = members.filter(function (m) { return m.category === c.id; }).length;
      return c.short + ': ' + cnt;
    }).join('  |  ');

    if (want('resumo')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Resumo da Seleção (' + members.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Distribuição por Sector', 'Distribuição por Categoria']],
      body: [[safePdfText(secSummary), safePdfText(catSummary)]]
    }));

    }
    if (want('lista')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Lista Nominal da Equipa');

    var rows = members.map(function (m) {
      var roleMeta = App.CONFIG.ROLES[m.role] || App.CONFIG.ROLES.membro;
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var stay = (m.stayStartDate || m.stayEndDate)
        ? ((m.stayStartDate ? D.formatDatePT(m.stayStartDate) : '...') + ' a ' + (m.stayEndDate ? D.formatDatePT(m.stayEndDate) : '...'))
        : 'Permanente';
      return [
        safePdfText(App.formatMemberName(m)),
        safePdfText(m.title || '-'),
        safePdfText(m.email || '-'),
        safePdfText(m.sector),
        safePdfText(m.category),
        safePdfText((App.formatMemberIdentification && App.formatMemberIdentification(m)) || '-'),
        safePdfText(m.specialty || App.CONFIG.DEFAULT_SPECIALTY),
        safePdfText(roleMeta.label),
        safePdfText(stay),
        D.formatNumberPT(vac.usedDays) + ' / ' + D.formatNumberPT(vac.quota) + ' (Disp: ' + D.formatNumberPT(vac.remainingDays) + 'd)' + (vac.excessDays > 0 ? ' Excede: ' + D.formatNumberPT(vac.excessDays) + 'd' : ''),
        m.active === false ? 'Inativo' : 'Ativo'
      ];
    });

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Nome', 'Título', 'Email', 'Sector', 'Categoria', 'Identificação', 'Especialidade', 'Função', 'Permanência', 'Férias (' + year + ')', 'Estado']],
      body: rows.length ? rows : [['Sem elementos para os filtros selecionados', '', '', '', '', '', '', '', '', '', '']],
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 6.7 }),
      columnStyles: { 0: { fontStyle: 'bold' }, 10: { halign: 'center', fontStyle: 'bold' } },
      didParseCell: function (data) {
        if (data.section === 'body' && data.column.index === 7 && members[data.row.index]) {
          var rMeta = App.CONFIG.ROLES[members[data.row.index].role];
          if (rMeta && rMeta.bg && rMeta.color) {
            data.cell.styles.fillColor = hexToRgb(rMeta.bg);
            data.cell.styles.textColor = hexToRgb(rMeta.color);
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (data.section === 'body' && data.column.index === 10 && members[data.row.index]) {
          var active = members[data.row.index].active !== false;
          data.cell.styles.textColor = active ? [22, 101, 52] : [153, 27, 27];
        }
      }
    }));
    }

    stampHeaderAndFooter(doc, 'Lista da Equipa', 'Membros, Especialidades, Permanência e Acessos', filtersSummary || 'Sem filtros adicionais');
    doc.save('equipa_' + D.todayISO() + '.pdf');
  }

  // 9. PDF INTERNOS, ESTÁGIOS E AVALIAÇÕES
  function exportInternsPDF(interns, rotations, evaluations, filtersSummary, year) {
    var doc = createDoc('landscape');
    var customHolidays = App.Store.getState().settings.customHolidays || [];
    var y = 29;
    var ifeCount = interns.filter(function (m) { return m.category === 'Interno Formação Específica'; }).length;
    var ifgCount = interns.filter(function (m) { return m.category === 'Interno Formação Geral'; }).length;
    var evalList = Array.isArray(evaluations) ? evaluations : [];

    if (want('resumo')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Resumo de Internos (' + interns.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Total Internos', 'IFE (Formação Específica)', 'IFG (Formação Geral)', 'Estágios Registados', 'Avaliações Registadas']],
      body: [[String(interns.length), String(ifeCount), String(ifgCount), String(rotations.length), String(evalList.length)]],
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
    }));

    }
    if (want('lista')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Lista Nominal de Internos');
    var rows = interns.map(function (m) {
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var stay = (m.stayStartDate || m.stayEndDate)
        ? ((m.stayStartDate ? D.formatDatePT(m.stayStartDate) : '...') + ' a ' + (m.stayEndDate ? D.formatDatePT(m.stayEndDate) : '...'))
        : 'Permanente';
      return [
        safePdfText(App.formatMemberName(m)),
        safePdfText((App.formatMemberIdentification && App.formatMemberIdentification(m)) || '-'),
        safePdfText(App.getCategoryMeta(m.category).short),
        m.internStartDate ? D.formatDatePT(m.internStartDate) : '-',
        safePdfText(m.sector),
        safePdfText(m.specialty || App.CONFIG.DEFAULT_SPECIALTY),
        safePdfText(m.originService || '-'),
        safePdfText(tutor ? App.formatMemberName(tutor) : '-'),
        safePdfText(stay),
        D.formatNumberPT(vac.usedDays) + '/' + D.formatNumberPT(vac.quota) + ' (Disp: ' + D.formatNumberPT(vac.remainingDays) + 'd)' + (vac.excessDays > 0 ? ' Excede: ' + D.formatNumberPT(vac.excessDays) + 'd' : '')
      ];
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Nome', 'Mec. / OM', 'Tipologia', 'Início Internato', 'Sector', 'Especialidade', 'Origem', 'Orientador', 'Permanência', 'Férias (' + year + ')']],
      body: rows.length ? rows : [['Sem internos para os filtros selecionados', '', '', '', '', '', '', '', '', '']],
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 6.7 })
    }));
    }

    var internIds = {};
    interns.forEach(function (m) { internIds[m.id] = m; });
    var filteredRots = rotations.filter(function (r) { return !!internIds[r.memberId]; });
    if (filteredRots.length > 0 && want('estagios')) {
      y = drawSectionHeading(doc, sectionY(doc, true), 'Estágios & Rotações');
      var rotRows = filteredRots.map(function (r) {
        var m = internIds[r.memberId];
        var calc = D.calculateAbsenceDays({ startDate: r.startDate, endDate: r.endDate, period: 'full' }, customHolidays);
        return [
          safePdfText(App.formatMemberName(m)),
          safePdfText(m.sector),
          safePdfText(r.title),
          safePdfText(r.location || '-'),
          D.formatDatePT(r.startDate) + ' a ' + D.formatDatePT(r.endDate),
          D.formatNumberPT(calc.workingDays) + 'd',
          r.rotationType === 'externo' ? 'Externo (Calendários)' : 'Interno',
          safePdfText(r.notes || '-')
        ];
      });
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Interno', 'Sector', 'Estágio', 'Local / Serviço', 'Datas', 'Dias Úteis', 'Tipo', 'Observações']],
        body: rotRows
      }));
    }

    var filteredEvals = evalList.filter(function (ev) { return !!internIds[ev.memberId]; });
    if (filteredEvals.length > 0 && want('avaliacoes')) {
      y = drawSectionHeading(doc, sectionY(doc, true), 'Avaliações de Internos');
      var evalRows = filteredEvals.map(function (ev) {
        var m = internIds[ev.memberId];
        var evMeta = App.CONFIG.EVALUATION_TYPES[ev.evaluationType] || App.CONFIG.EVALUATION_TYPES.estagio;
        var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean).join('; ');
        return [
          safePdfText(App.formatMemberName(m)),
          safePdfText(m.specialty || App.CONFIG.DEFAULT_SPECIALTY),
          safePdfText(evMeta.label),
          safePdfText(ev.subject || '-'),
          safePdfText(ev.residencyYear || '-'),
          D.formatDatePT(ev.evaluationDate),
          safePdfText(jury || '-'),
          (ev.score !== null && ev.score !== undefined) ? (App.formatScorePT(ev.score) + ' / 20') : 'Agendada'
        ];
      });
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Interno', 'Especialidade', 'Tipo', 'Designação', 'Ano Internato', 'Data', 'Júri', 'Classificação']],
        body: evalRows,
        columnStyles: { 7: { halign: 'right', fontStyle: 'bold' } }
      }));
    }

    stampHeaderAndFooter(doc, 'Gestão de Internos (IFE / IFG)', 'Lista de Internos, Estágios e Avaliações', filtersSummary || 'Todos os internos');
    doc.save('internos_' + D.todayISO() + '.pdf');
  }

  // 10. PDF ALUNOS E AVALIAÇÕES
  function exportStudentsPDF(students, evaluations, filtersSummary) {
    var doc = createDoc('landscape');
    var y = 29;
    var fmulCount = students.filter(function (m) {
      return ((m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL).trim()) === 'FMUL';
    }).length;
    var evalList = Array.isArray(evaluations) ? evaluations : [];
    var stuIds = {};
    students.forEach(function (m) { stuIds[m.id] = m; });
    var filteredEvals = evalList.filter(function (ev) { return !!stuIds[ev.memberId]; });

    if (want('resumo')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Resumo de Alunos (' + students.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Total Alunos', 'FMUL', 'Outras Faculdades', 'Avaliações Registadas']],
      body: [[String(students.length), String(fmulCount), String(students.length - fmulCount), String(filteredEvals.length)]],
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
    }));

    }
    if (want('lista')) {
    y = drawSectionHeading(doc, sectionY(doc), 'Lista Nominal de Alunos');
    var rows = students.map(function (m) {
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      var stay = (m.stayStartDate || m.stayEndDate)
        ? ((m.stayStartDate ? D.formatDatePT(m.stayStartDate) : '...') + ' a ' + (m.stayEndDate ? D.formatDatePT(m.stayEndDate) : '...'))
        : 'Permanente';
      return [
        safePdfText(App.formatMemberName(m)),
        safePdfText(m.studentNumber || '-'),
        safePdfText(m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL),
        safePdfText(m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR),
        safePdfText(m.sector),
        safePdfText(tutor ? App.formatMemberName(tutor) : '-'),
        safePdfText(stay),
        safePdfText(m.trainingNotes || '-')
      ];
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Nome', 'Nº Aluno', 'Faculdade', 'Ano Curricular', 'Sector', 'Tutor', 'Permanência', 'Observações']],
      body: rows.length ? rows : [['Sem alunos para os filtros selecionados', '', '', '', '', '', '', '']],
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 7 })
    }));
    }

    if (filteredEvals.length > 0 && want('avaliacoes')) {
      y = drawSectionHeading(doc, sectionY(doc, true), 'Avaliações de Alunos');
      var evalRows = filteredEvals.map(function (ev) {
        var m = stuIds[ev.memberId];
        var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean).join('; ');
        return [
          safePdfText(App.formatMemberName(m)),
          safePdfText((m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) + ' · ' + (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR)),
          safePdfText(ev.subject || '-'),
          D.formatDatePT(ev.evaluationDate),
          safePdfText(jury || '-'),
          (ev.score !== null && ev.score !== undefined) ? (App.formatScorePT(ev.score) + ' / 20') : 'Agendada'
        ];
      });
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Aluno', 'Faculdade / Ano', 'Designação', 'Data', 'Júri', 'Classificação']],
        body: evalRows,
        columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } }
      }));
    }

    stampHeaderAndFooter(doc, 'Gestão de Alunos', 'Lista de Alunos e Avaliações', filtersSummary || 'Todos os alunos');
    doc.save('alunos_' + D.todayISO() + '.pdf');
  }

  // 11. PDF MAPA TEMPORAL (GANTT) DE INTERNOS OU ALUNOS (modelo de App.GanttMap)
  var GANTT_STAY = TEAL;
  var GANTT_EXT = [217, 119, 6];
  var GANTT_INT = [2, 132, 199];

  function exportGanttPDF(model, opts, filename) {
    // Se o cabeçalho de um sector ficar isolado no fim de uma página, volta a desenhar com uma quebra antes dele.
    var breaks = [];
    var res = drawGanttDoc(model, opts, breaks);
    while (res.orphan && breaks.indexOf(res.orphan) < 0) {
      breaks.push(res.orphan);
      res = drawGanttDoc(model, opts, breaks);
    }
    res.doc.save(filename);
  }

  // breaks: sectores que começam numa página nova. Devolve { doc, orphan } (orphan: sector cujo
  // cabeçalho ficou separado da primeira pessoa).
  function drawGanttDoc(model, opts, breaks) {
    var doc = createDoc('landscape');
    var withPeople = !!opts.withPeople;
    var pagePerSector = withPeople && !!opts.pagePerSector;
    var orphan = null;
    var scale = Number(cfgValue('fontScale', 1)) || 1;
    var margin = 8;
    var pageW = doc.internal.pageSize.getWidth();
    var avail = pageW - margin * 2;
    var personW = Math.min(58, avail * 0.21);
    var monthW = (avail - personW) / 12;
    var chipFont = 5.6 * scale;
    var barH = 1.8;
    var gap = 0.7;

    function chipsOf(cell) {
      if (!cell) return [];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(chipFont);
      return cell.rotations.map(function (r) {
        var chip = { color: r.rotationType === 'externo' ? GANTT_EXT : GANTT_INT, lines: [], font: chipFont };
        if (opts.withRotations) {
          var title = safePdfText(r.title);
          var maxW = monthW - 2.2;
          // Reduz a letra (até 3,6 pt) para a palavra mais longa caber sem ser partida.
          doc.setFontSize(chipFont);
          var longest = Math.max.apply(null, title.split(/\s+/).map(function (wd) { return doc.getTextWidth(wd); }));
          if (longest > maxW) chip.font = Math.max(3.6, chipFont * maxW / longest * 0.98);
          doc.setFontSize(chip.font);
          chip.lines = doc.splitTextToSize(title, maxW);
        }
        chip.lineH = chip.font * 0.41;
        return chip;
      });
    }
    function chipHeight(chip) { return chip.lines.length ? chip.lines.length * chip.lineH + 1.1 : barH; }
    function contentHeight(cell, chips) {
      var h = cell && cell.inStay ? barH : 0;
      chips.forEach(function (c) { h += (h ? gap : 0) + chipHeight(c); });
      return h;
    }

    function ratios(months) { return months.map(App.GanttMap.ratio); }

    function drawTable(startY, groups, footers, people) {
      var body = [];
      var meta = [];
      groups.forEach(function (g) {
        body.push([safePdfText(g.meta.label) + '\n' + safePdfText(g.countLabel)].concat(ratios(g.months)));
        meta.push({ type: 'sector', group: g });
        if (!people) return;
        g.rows.forEach(function (r) {
          var chips = r.cells.map(chipsOf);
          body.push([safePdfText(App.formatMemberName(r.member)) + '\n' + safePdfText(App.GanttMap.memberDetail(model, r.member))].concat(r.cells.map(function () { return ''; })));
          meta.push({
            type: 'person', cells: r.cells, chips: chips,
            height: Math.max.apply(null, r.cells.map(function (c, i) { return contentHeight(c, chips[i]); })) + 2
          });
        });
      });
      footers.forEach(function (f) {
        body.push([safePdfText(f.label)].concat(ratios(f.months)));
        meta.push({ type: 'footer', strong: f.strong });
      });
      var colStyles = { 0: { cellWidth: personW, halign: 'left' } };
      for (var i = 1; i <= 12; i++) colStyles[i] = { cellWidth: monthW, halign: 'center' };
      var base = baseTableOptions(startY);
      var lastOnPage = {};
      doc.autoTable(Object.assign(base, {
        theme: 'grid',
        margin: { top: 34, right: margin, bottom: 14, left: margin },
        head: [[model.personLabel].concat(D.MONTH_SHORT)],
        body: body,
        rowPageBreak: 'avoid',
        alternateRowStyles: {},
        styles: Object.assign(base.styles, { fontSize: 7, cellPadding: 1.2, valign: 'middle', lineColor: BORDER_GRAY }),
        headStyles: Object.assign(base.headStyles, { halign: 'center' }),
        columnStyles: colStyles,
        didParseCell: function (data) {
          if (data.section !== 'body') return;
          var rm = meta[data.row.index];
          var st = data.cell.styles;
          if (rm.type === 'person') {
            st.minCellHeight = rm.height;
          } else if (rm.type === 'sector') {
            st.fontStyle = 'bold';
            st.fillColor = hexToRgb(rm.group.meta.bg);
            if (data.column.index === 0) st.textColor = hexToRgb(rm.group.meta.color);
          } else {
            st.fontStyle = 'bold';
            st.fillColor = rm.strong ? [226, 232, 240] : [248, 250, 252];
          }
        },
        didDrawCell: function (data) {
          if (data.section !== 'body') return;
          if (data.column.index === 0) { lastOnPage[data.pageNumber] = data.row.index; return; }
          var rm = meta[data.row.index];
          var idx = data.column.index - 1;
          if (rm.type !== 'person' || !rm.cells[idx]) return;
          var c = data.cell;
          var x = c.x + 0.6;
          var w = c.width - 1.2;
          var y = c.y + (c.height - contentHeight(rm.cells[idx], rm.chips[idx])) / 2;
          if (rm.cells[idx].inStay) {
            doc.setFillColor(GANTT_STAY[0], GANTT_STAY[1], GANTT_STAY[2]);
            doc.roundedRect(x, y, w, barH, 0.8, 0.8, 'F');
            y += barH + gap;
          }
          rm.chips[idx].forEach(function (chip) {
            var h = chipHeight(chip);
            doc.setFillColor(chip.color[0], chip.color[1], chip.color[2]);
            doc.roundedRect(x, y, w, h, 0.6, 0.6, 'F');
            if (chip.lines.length) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(chip.font);
              doc.setTextColor(255, 255, 255);
              chip.lines.forEach(function (ln, li) {
                doc.text(ln, x + w / 2, y + 0.55 + chip.lineH * (li + 0.78), { align: 'center' });
              });
            }
            y += h + gap;
          });
        }
      }));
      Object.keys(lastOnPage).forEach(function (pg) {
        var i = lastOnPage[pg];
        if (!orphan && people && meta[i].type === 'sector' && i < meta.length - 1) orphan = meta[i].group.sectorId;
      });
    }

    if (pagePerSector) {
      model.groups.forEach(function (g, i) {
        if (i > 0) doc.addPage();
        drawTable(34, [g], [], true);
      });
      // Última página: resumo por sector e totais do serviço.
      doc.addPage();
      drawTable(34, model.groups, model.footers, false);
    } else {
      // Um bloco por cada quebra de página pedida; os totais ficam no último.
      var blocks = [[]];
      model.groups.forEach(function (g) {
        if (breaks.indexOf(g.sectorId) >= 0) blocks.push([]);
        blocks[blocks.length - 1].push(g);
      });
      blocks.forEach(function (groups, i) {
        if (i > 0) doc.addPage();
        drawTable(34, groups, i === blocks.length - 1 ? model.footers : [], withPeople);
      });
    }

    stampHeaderAndFooter(doc, model.title + ' - ' + model.year,
      withPeople ? 'Permanências por mês e presentes/alocados por sector' : 'Presentes/alocados por sector',
      opts.filtersText);

    // Legenda (todas as páginas) e regra de contagem.
    var legend = [];
    if (withPeople) {
      legend.push([GANTT_STAY, 'Permanência no sector']);
      if (model.isInterns) legend.push([GANTT_EXT, 'Estágio externo'], [GANTT_INT, 'Estágio interno']);
    }
    for (var p = 1; p <= doc.getNumberOfPages(); p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      var lx = margin;
      legend.forEach(function (l) {
        doc.setFillColor(l[0][0], l[0][1], l[0][2]);
        doc.roundedRect(lx, 26.6, 4, 1.8, 0.6, 0.6, 'F');
        doc.setTextColor(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2]);
        doc.text(l[1], lx + 5, 28.2);
        lx += 5 + doc.getTextWidth(l[1]) + 5;
      });
      doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
      doc.text(doc.splitTextToSize(safePdfText(App.GanttMap.RULE_NOTE), pageW - margin - lx), lx, 27.4);
    }
    return { doc: doc, orphan: orphan };
  }

  App.PdfExport = {
    exportGanttPDF: exportGanttPDF,
    drawGanttDoc: drawGanttDoc,
    exportAnnualPDF: exportAnnualPDF,
    exportMonthlyPDF: exportMonthlyPDF,
    exportMonthlySummaryPDF: exportMonthlySummaryPDF,
    exportAnnualAggregatedPDF: exportAnnualAggregatedPDF,
    exportWeeklyPDF: exportWeeklyPDF,
    exportDailyPDF: exportDailyPDF,
    exportListPDF: exportListPDF,
    exportAnalyticsPDF: exportAnalyticsPDF,
    exportTeamPDF: exportTeamPDF,
    exportInternsPDF: exportInternsPDF,
    exportStudentsPDF: exportStudentsPDF,
    withConfig: withConfig
  };
})(window);
