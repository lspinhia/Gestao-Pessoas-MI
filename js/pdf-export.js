(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var FOOTER_TEXT = (App.getCopyrightText && App.getCopyrightText()) || '© 2026 Luís Santos Pinheiro - desenvolvido com Antigravity e Claude Code';
  var TEAL = [15, 118, 110];
  var SLATE_DARK = [30, 41, 59];
  var SLATE_MUTED = [100, 116, 139];
  var BORDER_GRAY = [203, 213, 225];

  function createDoc(orientation) {
    var JsPdfCtor = (global.jspdf && global.jspdf.jsPDF) || global.jsPDF;
    if (!JsPdfCtor) {
      throw new Error('Biblioteca jsPDF não carregada.');
    }
    var doc = new JsPdfCtor({ orientation: orientation || 'landscape', unit: 'mm', format: 'a4' });
    if (typeof doc.autoTable !== 'function') {
      throw new Error('Plugin jsPDF-AutoTable não carregado.');
    }
    return doc;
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
    } else if (filters.sector && filters.sector !== 'ALL') {
      parts.push('Sector: ' + filters.sector);
    } else if (visibleSectors.length === 1) {
      parts.push('Sector: ' + visibleSectors[0].label);
    } else {
      parts.push('Sectores: Todos');
    }
    if (filters.category && filters.category !== 'ALL') parts.push('Categoria: ' + filters.category);
    if (filters.memberId && filters.memberId !== 'ALL') {
      var mem = App.Store.getMemberById(filters.memberId);
      if (mem) parts.push('Pessoa: ' + App.formatMemberName(mem));
    }
    if (options.reason && options.reason !== 'ALL') parts.push('Razão: ' + options.reason);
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
    y = drawSectionHeading(doc, y, 'Resumo Executivo de ' + year);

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

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Evolução Mensal por Razão (Dias Úteis)');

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

    // Página 2: Mapa Anual por Pessoa x 12 Meses
    doc.addPage();
    y = 29;
    y = drawSectionHeading(doc, y, 'Mapa Anual por Pessoa (Dias Úteis Ausentes por Mês e Saldo de Férias)');

    var members = App.Store.filterMembers(options.filters, { start: startIso, end: endIso });
    var absences = App.Store.getState().absences.filter(function (a) {
      if (a.status === 'rejeitada') return false;
      if (a.status === 'pendente' && !options.includePending) return false;
      if (options.reason && options.reason !== 'ALL' && a.reason !== options.reason) return false;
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
        .concat([D.formatNumberPT(mTotal), D.formatNumberPT(vac.usedDays) + '/' + vac.quota]);
    });

    var colSt = { 0: { halign: 'left', cellWidth: 46, fontStyle: 'bold' }, 1: { halign: 'center', cellWidth: 16 }, 2: { halign: 'center', cellWidth: 13 } };
    for (var ci = 3; ci <= 16; ci++) colSt[ci] = { halign: 'right' };

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Pessoa', 'Sector', 'Cat.'].concat(D.MONTH_SHORT).concat(['Total', 'Férias'])],
      body: personRows,
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 6.8, cellPadding: 1.6 }),
      columnStyles: colSt
    }));

    // Feriados PT do Ano
    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Feriados de Portugal (' + year + ')');
    var holidays = D.getAllHolidaysForYear(year, customHolidays);
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Data', 'Dia da Semana', 'Feriado', 'Tipo']],
      body: holidays.map(function (h) {
        return [D.formatDatePT(h.date), D.WEEKDAYS_MON_FULL[D.weekdayMon0(h.date)], safePdfText(h.name), h.type === 'nacional' ? 'Nacional PT' : 'Municipal / Local'];
      }),
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 7.5 })
    }));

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
        var txt = App.formatMemberName(mem) + ' - ' + rMeta.label.slice(0, 8) + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' (P)' : '');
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

    if (monthAbsList.length > 0) {
      doc.addPage();
      var ty = drawSectionHeading(doc, 29, 'Detalhe Completo das Ausências - ' + monthLabel);
      var customHolidays = App.Store.getState().settings.customHolidays || [];
      var rows = monthAbsList.map(function (a) {
        var m = App.Store.getMemberById(a.memberId);
        var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
        var sMeta = App.CONFIG.STATUSES[a.status] || App.CONFIG.STATUSES.pendente;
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
          safePdfText(sMeta.label),
          safePdfText(a.notes || '-')
        ];
      });
      doc.autoTable(Object.assign(baseTableOptions(ty), {
        head: [['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', 'Razão', 'Período', 'Dias Úteis', 'Estado', 'Observações']],
        body: rows,
        columnStyles: { 7: { halign: 'right', fontStyle: 'bold' } }
      }));
    }

    stampHeaderAndFooter(doc, 'Calendário Mensal - ' + monthLabel, 'Vista de Grelha e Detalhe de Ausências', formatFiltersSummary(options));
    doc.save('calendario_mensal_' + year + '_' + D.pad2(monthIndex0 + 1) + '.pdf');
  }

  // 3. PDF MENSAL (RESUMO ANÓNIMO)
  function exportMonthlySummaryPDF(summaryData, options) {
    var doc = createDoc('landscape');
    var monthLabel = D.MONTH_NAMES[summaryData.month] + ' ' + summaryData.year;
    var numDays = summaryData.days.length;

    var head = ['Categoria / Indicador'].concat(summaryData.days.map(function (iso, idx) {
      var snap = summaryData.snapshots[idx];
      var wd = D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)].slice(0, 1);
      return String(idx + 1) + '\n' + (snap.holiday ? 'F' : wd);
    })).concat(['Méd.']);

    function avg(sum) {
      return numDays > 0 ? D.formatNumberPT(Math.round((sum / numDays) * 10) / 10) : '0';
    }

    var body = [];
    var rowMeta = [];

    body.push([{ content: 'PRESENTES POR CATEGORIA (FTE)', colSpan: numDays + 2 }]);
    rowMeta.push({ type: 'group' });

    App.CONFIG.CATEGORIES.forEach(function (cat) {
      var sum = 0;
      var cells = summaryData.snapshots.map(function (sn) {
        var val = sn.categoryTotals[cat.id] ? sn.categoryTotals[cat.id].presentFTE : 0;
        sum += val;
        var hasCatAlert = sn.coverageAlerts.some(function (al) { return al.category === cat.id; });
        return D.formatNumberPT(val) + (hasCatAlert ? '!' : '');
      });
      body.push([cat.label].concat(cells).concat([avg(sum)]));
      rowMeta.push({ type: 'cat_present', catId: cat.id });
    });

    var sumTP = 0;
    body.push(['Total Presentes (FTE)'].concat(summaryData.snapshots.map(function (sn) {
      sumTP += sn.totals.presentFTE;
      var hasTot = sn.coverageAlerts.some(function (al) { return al.category === 'TOTAL'; });
      return D.formatNumberPT(sn.totals.presentFTE) + (hasTot ? '!' : '');
    })).concat([avg(sumTP)]));
    rowMeta.push({ type: 'total_present' });

    body.push([{ content: 'AUSENTES POR CATEGORIA (FTE)', colSpan: numDays + 2 }]);
    rowMeta.push({ type: 'group' });

    App.CONFIG.CATEGORIES.forEach(function (cat) {
      var sum = 0;
      var cells = summaryData.snapshots.map(function (sn) {
        var val = sn.categoryTotals[cat.id] ? sn.categoryTotals[cat.id].absentFTE : 0;
        sum += val;
        return D.formatNumberPT(val);
      });
      body.push([cat.label].concat(cells).concat([avg(sum)]));
      rowMeta.push({ type: 'cat_absent', catId: cat.id });
    });

    var sumTA = 0;
    body.push(['Total Ausentes (FTE)'].concat(summaryData.snapshots.map(function (sn) {
      sumTA += sn.totals.absentFTE;
      return D.formatNumberPT(sn.totals.absentFTE);
    })).concat([avg(sumTA)]));
    rowMeta.push({ type: 'total_absent' });

    body.push([{ content: 'CAPACIDADE DIÁRIA', colSpan: numDays + 2 }]);
    rowMeta.push({ type: 'group' });

    var sumEf = 0;
    body.push(['Efetivo no Período'].concat(summaryData.snapshots.map(function (sn) {
      sumEf += sn.totals.total;
      return String(sn.totals.total);
    })).concat([avg(sumEf)]));
    rowMeta.push({ type: 'normal' });

    var sumRt = 0;
    body.push(['% Presença'].concat(summaryData.snapshots.map(function (sn) {
      sumRt += sn.totals.presenceRate;
      return Math.round(sn.totals.presenceRate) + '%';
    })).concat([Math.round(sumRt / Math.max(1, numDays)) + '%']));
    rowMeta.push({ type: 'normal' });

    var colStyles = { 0: { halign: 'left', minCellWidth: 38, fontStyle: 'bold', cellPadding: { top: 1.0, right: 1.0, bottom: 1.0, left: 1.0 } } };
    for (var d = 1; d <= numDays; d++) colStyles[d] = { halign: 'center', cellWidth: 7.1 };
    colStyles[numDays + 1] = { halign: 'right', cellWidth: 11, fontStyle: 'bold' };

    doc.autoTable(Object.assign(baseTableOptions(28), {
      margin: { top: 28, right: 8, bottom: 14, left: 8 },
      head: [head],
      body: body,
      styles: {
        font: 'helvetica',
        fontSize: 5.5,
        cellPadding: { top: 1.0, right: 0.35, bottom: 1.0, left: 0.35 },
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
      columnStyles: colStyles,
      didParseCell: function (data) {
        if (data.section === 'head' && data.column.index >= 1 && data.column.index <= numDays) {
          var snH = summaryData.snapshots[data.column.index - 1];
          if (snH.holiday) data.cell.styles.fillColor = [180, 83, 9];
          else if (snH.isWeekend) data.cell.styles.fillColor = [71, 85, 105];
        }
        if (data.section !== 'body') return;
        var rm = rowMeta[data.row.index];
        if (rm.type === 'group') {
          data.cell.styles.fillColor = [226, 232, 240];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [30, 41, 59];
          return;
        }
        if (rm.type === 'total_present' || rm.type === 'total_absent') {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index >= 1 && data.column.index <= numDays) {
          var sn = summaryData.snapshots[data.column.index - 1];
          if (sn.holiday) data.cell.styles.fillColor = [254, 243, 199];
          else if (sn.isWeekend) data.cell.styles.fillColor = [241, 245, 249];

          if (rm.type === 'cat_present') {
            var hasCatAl = sn.coverageAlerts.some(function (al) { return al.category === rm.catId; });
            if (hasCatAl) {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = [153, 27, 27];
              data.cell.styles.fontStyle = 'bold';
            }
          } else if (rm.type === 'total_present') {
            var hasTotAl = sn.coverageAlerts.some(function (al) { return al.category === 'TOTAL'; });
            var hasAnyCatAl = sn.coverageAlerts.some(function (al) { return al.category !== 'TOTAL'; });
            if (hasTotAl) {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = [153, 27, 27];
              data.cell.styles.fontStyle = 'bold';
            } else if (hasAnyCatAl) {
              data.cell.styles.fillColor = [254, 243, 199];
              data.cell.styles.textColor = [146, 64, 14];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      }
    }));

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

    var y = doc.lastAutoTable.finalY + 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(SLATE_MUTED[0], SLATE_MUTED[1], SLATE_MUTED[2]);
    doc.text('Legenda: (!) Vermelho = alerta de cobertura mínima na categoria ou no total | Âmbar no Total = alerta numa categoria | F = Feriado PT', 12, y);
    y += 6;

    if (alertRows.length > 0) {
      y = drawSectionHeading(doc, y, 'Alertas de Cobertura Mínima no Mês (' + alertRows.length + ')');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Dia', 'Sector', 'Categoria / Regra', 'Presentes (FTE)', 'Mínimo Exigido']],
        body: alertRows,
        columnStyles: { 3: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] }, 4: { halign: 'right' } }
      }));
      y = doc.lastAutoTable.finalY + 6;
    }

    if (holRows.length > 0) {
      y = drawSectionHeading(doc, y, 'Feriados neste Mês');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Data', 'Feriado', 'Tipo']],
        body: holRows
      }));
    }

    // Página seguinte: Matriz Mensal por Pessoa (com sub-agrupamento hierárquico)
    var mpOpts = options || {};
    var mpGroupBy = mpOpts.groupBy === 'category' ? 'category' : 'sector';
    var mpMembers = App.Store.filterMembers(mpOpts.filters, { start: summaryData.days[0], end: summaryData.days[numDays - 1] });
    if (mpMembers.length > 0) {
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
      var hierarchy = getGroupHierarchy(mpGroupBy);

      var mpSecOf = function (m) { return App.Store.getMemberMainSector(m, summaryData.days[0], summaryData.days[numDays - 1], mpOpts.filters); };
      hierarchy.topDefs.forEach(function (top) {
        var topMembers = mpMembers.filter(function (m) {
          return hierarchy.isBySector ? mpSecOf(m) === top.id : m.category === top.id;
        });
        if (!topMembers.length) return;

        mpBody.push([{ content: safePdfText(top.label + ' (' + topMembers.length + ')'), colSpan: numDays + 1 }]);
        mpRowMeta.push({ type: 'group' });
        mpCellMeta.push([]);

        hierarchy.subDefs.forEach(function (sub) {
          var subMembers = topMembers.filter(function (m) {
            return hierarchy.isBySector ? m.category === sub.id : mpSecOf(m) === sub.id;
          });
          if (!subMembers.length) return;

          mpBody.push([{ content: safePdfText('  ' + sub.label + ' (' + subMembers.length + ')'), colSpan: numDays + 1 }]);
          mpRowMeta.push({ type: 'subgroup' });
          mpCellMeta.push([]);

          subMembers.forEach(function (m) {
            var rowLabel = safePdfText(App.formatMemberName(m) + '\n' + m.sector + ' - ' + App.getCategoryMeta(m.category).short);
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
                var txt = ab.status === 'pendente' ? '(P)' : (pMeta.short || rMeta.label.slice(0, 1).toUpperCase());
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
        });
      });

      var mpColStyles = { 0: { halign: 'left', minCellWidth: 42, fontStyle: 'bold', cellPadding: { top: 0.9, right: 1.0, bottom: 0.9, left: 1.0 } } };
      for (var md = 1; md <= numDays; md++) mpColStyles[md] = { halign: 'center', cellWidth: 7.4 };

      doc.addPage();
      var mpTitleY = drawSectionHeading(doc, 29, 'Matriz Mensal por Pessoa (' + (mpGroupBy === 'category' ? 'Categoria > Sector' : 'Sector > Categoria') + ')');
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

    stampHeaderAndFooter(doc, 'Resumo Mensal por Categoria - ' + monthLabel, 'Matriz Anónima de Presenças (FTE) e Matriz Mensal por Pessoa', formatFiltersSummary(options));
    doc.save('resumo_mensal_' + summaryData.year + '_' + D.pad2(summaryData.month + 1) + '.pdf');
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
    hierarchy.topDefs.forEach(function (top) {
      var topMembers = members.filter(function (m) {
        return hierarchy.isBySector ? wkSecOf(m) === top.id : m.category === top.id;
      });
      if (!topMembers.length) return;
      body.push([{ content: safePdfText(top.label + ' (' + topMembers.length + ')'), colSpan: 8 }]);
      rowMeta.push({ type: 'group' });

      hierarchy.subDefs.forEach(function (sub) {
        var subMembers = topMembers.filter(function (m) {
          return hierarchy.isBySector ? m.category === sub.id : wkSecOf(m) === sub.id;
        });
        if (!subMembers.length) return;
        body.push([{ content: safePdfText('  ' + sub.label + ' (' + subMembers.length + ')'), colSpan: 8 }]);
        rowMeta.push({ type: 'subgroup' });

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
                return ab.reason + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (ab.status === 'pendente' ? ' (P)' : '');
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
      doc.rect(12, y - 3, 186, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(146, 64, 14);
      doc.text(safePdfText('Feriado: ' + snap.holiday.name + ' (' + snap.holiday.type + ')'), 15, y + 2);
      y += 10;
    } else if (snap.isWeekend) {
      doc.setFillColor(239, 246, 255);
      doc.rect(12, y - 3, 186, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 64, 175);
      doc.text('Fim-de-semana (sem alertas de cobertura mínima para dias não úteis)', 15, y + 2);
      y += 10;
    }

    if (snap.coverageAlerts.length > 0) {
      y = drawSectionHeading(doc, y, 'Alertas de Cobertura Mínima (!)');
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
      y = doc.lastAutoTable.finalY + 7;
    }

    y = drawSectionHeading(doc, y, 'Resumo por Categoria');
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

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Presentes no Dia (por Categoria)');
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

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Ausentes no Dia (por Categoria)');
    var absRows = [];
    App.CONFIG.CATEGORIES.forEach(function (cat) {
      (snap.absentByCategory[cat.id] || []).forEach(function (it) {
        it.absences.forEach(function (ab) {
          var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
          var sMeta = App.CONFIG.STATUSES[ab.status] || App.CONFIG.STATUSES.pendente;
          absRows.push([
            safePdfText(cat.label),
            safePdfText(App.formatMemberName(it.member)),
            safePdfText(it.member.sector),
            safePdfText(ab.reason),
            safePdfText(pMeta.label),
            safePdfText(sMeta.label),
            safePdfText(ab.notes || '-')
          ]);
        });
      });
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Categoria', 'Pessoa', 'Sector', 'Razão', 'Período', 'Estado', 'Observações']],
      body: absRows.length ? absRows : [['-', 'Sem ausências registadas neste dia', '-', '-', '-', '-', '-']]
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Matriz Sector x Categoria (Presentes FTE / Efetivo)');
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

    stampHeaderAndFooter(doc, 'Folha Diária de Presenças e Ausências', D.formatDateLongPT(isoDate), formatFiltersSummary(options));
    doc.save('presencas_dia_' + isoDate + '.pdf');
  }

  // 6. PDF LISTA DE AUSÊNCIAS
  function exportListPDF(records, options) {
    var doc = createDoc('landscape');
    var totalDays = 0;
    var body = records.map(function (it) {
      totalDays += it.calc.workingDays;
      var pMeta = App.CONFIG.PERIODS[it.absence.period] || App.CONFIG.PERIODS.full;
      var sMeta = App.CONFIG.STATUSES[it.absence.status] || App.CONFIG.STATUSES.pendente;
      return [
        D.formatDatePT(it.absence.startDate),
        D.formatDatePT(it.absence.endDate),
        safePdfText(App.formatMemberName(it.member)),
        safePdfText(it.member.sector),
        safePdfText(it.member.category),
        safePdfText(it.absence.reason),
        safePdfText(pMeta.label),
        D.formatNumberPT(it.calc.workingDays),
        safePdfText(sMeta.label),
        safePdfText(it.absence.notes || '-')
      ];
    });
    body.push(['TOTAL', records.length + ' registo(s)', '', '', '', '', '', D.formatNumberPT(totalDays), '', '']);

    doc.autoTable(Object.assign(baseTableOptions(28), {
      head: [['Início', 'Fim', 'Pessoa', 'Sector', 'Categoria', 'Razão', 'Período', 'Dias Úteis', 'Estado', 'Observações']],
      body: body,
      columnStyles: { 7: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: function (data) {
        if (data.section === 'body' && data.row.index === body.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        }
      }
    }));

    stampHeaderAndFooter(doc, 'Lista de Ausências da Equipa', 'Registo Consolidado de Ausências', formatFiltersSummary(options));
    doc.save('lista_ausencias_' + D.todayISO() + '.pdf');
  }

  // 7. PDF ANÁLISES
  function exportAnalyticsPDF(analyticsData, filtersText) {
    var doc = createDoc('landscape');
    var reasons = App.CONFIG.ABSENCE_REASONS;
    var y = 29;
    y = drawSectionHeading(doc, y, 'Indicadores Gerais do Período (' + D.formatDatePT(analyticsData.startDate) + ' a ' + D.formatDatePT(analyticsData.endDate) + ')');

    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Taxa Média Presença', 'Dias Úteis Ausência', 'Dias Calendário Ausência', 'Membros', 'Dias Úteis Período', 'Dias Alerta Cobertura', 'Pedidos Pendentes']],
      body: [[
        analyticsData.avgPresenceRate + '%',
        D.formatNumberPT(analyticsData.totalWorkingAbsences),
        D.formatNumberPT(analyticsData.totalCalendarAbsences),
        String(analyticsData.membersCount),
        String(analyticsData.workingDaysCount),
        String(analyticsData.alertDaysList.length),
        String(analyticsData.pendingCount)
      ]],
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Análise por Sector');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Sector', 'Membros', 'Total Dias', 'Média/Pessoa', 'Presença', 'Alertas'].concat(reasons.map(function (r) { return r.label.split(' ')[0]; }))],
      body: analyticsData.bySector.map(function (s) {
        return [safePdfText(s.sector), String(s.membersCount), D.formatNumberPT(s.workingDays), D.formatNumberPT(s.avgPerPerson), s.presenceRate + '%', String(s.alertDays)]
          .concat(reasons.map(function (r) { return D.formatNumberPT(s.reasons[r.id] || 0); }));
      }),
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'right', fontSize: 7 }),
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Análise por Categoria');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Categoria', 'Membros', 'Total Dias', 'Média/Pessoa', 'Presença'].concat(reasons.map(function (r) { return r.label.split(' ')[0]; }))],
      body: analyticsData.byCategory.map(function (c) {
        return [safePdfText(c.category), String(c.membersCount), D.formatNumberPT(c.workingDays), D.formatNumberPT(c.avgPerPerson), c.presenceRate + '%']
          .concat(reasons.map(function (r) { return D.formatNumberPT(c.reasons[r.id] || 0); }));
      }),
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'right', fontSize: 7 }),
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } }
    }));

    doc.addPage();
    y = drawSectionHeading(doc, 29, 'Análise Individual e Plafond Anual de Férias');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Pessoa', 'Sector', 'Cat.', 'Total Úteis', 'Presença'].concat(reasons.map(function (r) { return r.label.split(' ')[0]; })).concat(['Férias Goz./Plaf.', 'Férias Disp.'])],
      body: analyticsData.byPerson.map(function (p) {
        var v = p.vacation;
        return [
          safePdfText(App.formatMemberName(p.member)),
          safePdfText(p.member.sector),
          safePdfText(App.getCategoryMeta(p.member.category).short),
          D.formatNumberPT(p.workingDays),
          p.presenceRate + '%'
        ].concat(reasons.map(function (r) { return D.formatNumberPT(p.reasons[r.id] || 0); }))
          .concat([D.formatNumberPT(v.usedDays) + '/' + v.quota, D.formatNumberPT(v.remainingDays) + 'd']);
      }),
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'right', fontSize: 6.7 }),
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 42 }, 1: { halign: 'center' }, 2: { halign: 'center' } }
    }));

    if (analyticsData.alertDaysList.length > 0) {
      y = doc.lastAutoTable.finalY + 7;
      y = drawSectionHeading(doc, y, 'Dias Críticos de Cobertura Mínima');
      doc.autoTable(Object.assign(baseTableOptions(y), {
        head: [['Dia', 'Alertas Detetados']],
        body: analyticsData.alertDaysList.map(function (item) {
          var txt = item.alerts.map(function (al) {
            return al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
          }).join('; ');
          return [D.formatDatePT(item.date), safePdfText(txt)];
        })
      }));
    }

    stampHeaderAndFooter(doc, 'Relatório Analítico de Presenças e Ausências', D.formatDatePT(analyticsData.startDate) + ' a ' + D.formatDatePT(analyticsData.endDate), filtersText);
    doc.save('analises_equipa_' + analyticsData.startDate + '_a_' + analyticsData.endDate + '.pdf');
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

    y = drawSectionHeading(doc, y, 'Resumo da Seleção (' + members.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Distribuição por Sector', 'Distribuição por Categoria']],
      body: [[safePdfText(secSummary), safePdfText(catSummary)]]
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Lista Nominal da Equipa');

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
        D.formatNumberPT(vac.usedDays) + ' / ' + vac.quota + ' (Disp: ' + D.formatNumberPT(vac.remainingDays) + 'd)',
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

    y = drawSectionHeading(doc, y, 'Resumo de Internos (' + interns.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Total Internos', 'IFE (Formação Específica)', 'IFG (Formação Geral)', 'Estágios Registados', 'Avaliações Registadas']],
      body: [[String(interns.length), String(ifeCount), String(ifgCount), String(rotations.length), String(evalList.length)]],
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Lista Nominal de Internos');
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
        D.formatNumberPT(vac.usedDays) + '/' + vac.quota + ' (Disp: ' + D.formatNumberPT(vac.remainingDays) + 'd)'
      ];
    });
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Nome', 'Mec. / OM', 'Tipologia', 'Início Internato', 'Sector', 'Especialidade', 'Origem', 'Orientador', 'Permanência', 'Férias (' + year + ')']],
      body: rows.length ? rows : [['Sem internos para os filtros selecionados', '', '', '', '', '', '', '', '', '']],
      styles: Object.assign(baseTableOptions(y).styles, { fontSize: 6.7 })
    }));

    var internIds = {};
    interns.forEach(function (m) { internIds[m.id] = m; });
    var filteredRots = rotations.filter(function (r) { return !!internIds[r.memberId]; });
    if (filteredRots.length > 0) {
      doc.addPage();
      y = drawSectionHeading(doc, 29, 'Estágios & Rotações');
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
    if (filteredEvals.length > 0) {
      doc.addPage();
      y = drawSectionHeading(doc, 29, 'Avaliações de Internos');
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

    y = drawSectionHeading(doc, y, 'Resumo de Alunos (' + students.length + ' elemento(s))');
    doc.autoTable(Object.assign(baseTableOptions(y), {
      head: [['Total Alunos', 'FMUL', 'Outras Faculdades', 'Avaliações Registadas']],
      body: [[String(students.length), String(fmulCount), String(students.length - fmulCount), String(filteredEvals.length)]],
      styles: Object.assign(baseTableOptions(y).styles, { halign: 'center', fontStyle: 'bold' })
    }));

    y = doc.lastAutoTable.finalY + 7;
    y = drawSectionHeading(doc, y, 'Lista Nominal de Alunos');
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

    if (filteredEvals.length > 0) {
      doc.addPage();
      y = drawSectionHeading(doc, 29, 'Avaliações de Alunos');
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

  App.PdfExport = {
    exportAnnualPDF: exportAnnualPDF,
    exportMonthlyPDF: exportMonthlyPDF,
    exportMonthlySummaryPDF: exportMonthlySummaryPDF,
    exportWeeklyPDF: exportWeeklyPDF,
    exportDailyPDF: exportDailyPDF,
    exportListPDF: exportListPDF,
    exportAnalyticsPDF: exportAnalyticsPDF,
    exportTeamPDF: exportTeamPDF,
    exportInternsPDF: exportInternsPDF,
    exportStudentsPDF: exportStudentsPDF
  };
})(window);
